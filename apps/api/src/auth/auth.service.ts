/**
 * Serviço de autenticação da instaladora.
 * Emite access tokens curtos e refresh tokens rotativos com hash armazenado.
 * Implementa rotação transacional e revogação de toda a família em reuso.
 */

import type { JwtSignOptions } from "@nestjs/jwt";
import {
  Injectable,
  ForbiddenException,
  UnauthorizedException,
  Logger,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { PrismaService } from "../prisma/prisma.service";
import { ConfigService } from "@nestjs/config";
import type { Prisma } from "@prisma/client";
import * as argon2 from "argon2";
import { randomUUID } from "node:crypto";

/** Refresh token expira em 7 dias. */
const REFRESH_TTL_DAYS = 7;

interface TokenPayload {
  sub: string;
  email: string;
  role: string;
}

/** Payload do refresh token: `jti` é o id do registro armazenado. */
type RefreshPayload = TokenPayload & { jti: string };

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private dummyHash?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Gera o hash argon2id de uma senha em texto plano.
   */
  async hashPassword(password: string): Promise<string> {
    return argon2.hash(password, { type: argon2.argon2id });
  }

  /**
   * Verifica se uma senha em texto plano corresponde ao hash armazenado.
   */
  async verifyPassword(
    password: string,
    hash: string,
  ): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  /**
   * Emite um par de tokens (access + refresh) para o usuário informado.
   * Armazena o hash do refresh token com família e expiração.
   *
   * @param userId - UUID do usuário
   * @param email - Email do usuário
   * @param role - Papel do usuário (sales ou admin)
   * @param family - Família de rotação; nova quando omitida (login)
   * @param db - Cliente Prisma ou transação em andamento
   * @returns Tokens em texto puro e o id do registro criado
   */
  async issueTokens(
    userId: string,
    email: string,
    role: string,
    family: string = randomUUID(),
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<{ id: string; accessToken: string; refreshToken: string }> {
    const payload: TokenPayload = { sub: userId, email, role };
    const id = randomUUID();
    const accessToken = this.jwt.sign(payload, {
      secret: this.config.get<string>("jwtSecret") ?? "",
      expiresIn: (this.config.get<string>("jwtExpiresIn") ?? "15m") as JwtSignOptions["expiresIn"],
    });
    const refreshToken = this.jwt.sign(
      { ...payload, jti: id },
      {
        secret: this.config.get<string>("refreshTokenSecret") ?? "",
        expiresIn: `${REFRESH_TTL_DAYS}d`,
      },
    );

    await db.refreshToken.create({
      data: {
        id,
        userId,
        tokenHash: await this.hashPassword(refreshToken),
        family,
        expiresAt: new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000),
      },
    });

    return { id, accessToken, refreshToken };
  }

  /**
   * Autentica o usuário por email e senha. A resposta é a mesma para email
   * inexistente e senha incorreta, para não revelar quais contas existem.
   *
   * @param email - Email do usuário
   * @param password - Senha em texto plano
   * @returns Usuário autenticado (sem o hash da senha)
   */
  async validateUser(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    // Sem usuário, verifica contra um hash descartável para igualar o tempo.
    this.dummyHash ??= this.hashPassword(randomUUID());
    const passwordValid = await this.verifyPassword(
      password,
      user?.passwordHash ?? (await this.dummyHash),
    );
    if (!user || !passwordValid) {
      throw new UnauthorizedException("Credenciais inválidas");
    }

    return { id: user.id, email: user.email, role: user.role };
  }

  /**
   * Faz login: valida credenciais e emite par de tokens.
   *
   * @param email - Email do usuário
   * @param password - Senha em texto plano
   * @returns Access token e refresh token
   */
  async login(email: string, password: string) {
    const user = await this.validateUser(email, password);
    return this.issueTokens(user.id, user.email, user.role);
  }

  /**
   * Rotaciona o refresh token: revoga o atual e cria o sucessor na mesma
   * família, em uma única transação. O reuso de um token já rotacionado,
   * inclusive em duas chamadas simultâneas, revoga a família inteira.
   *
   * @param refreshToken - Refresh token texto puro enviado pelo cliente
   * @returns Novo access token e novo refresh token
   */
  async rotate(refreshToken: string) {
    const stored = await this.findSession(refreshToken);
    if (!stored || stored.record.expiresAt < new Date()) {
      throw new ForbiddenException("Refresh token inválido ou expirado");
    }
    const { record, payload } = stored;

    const next = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.refreshToken.updateMany({
        where: { id: record.id, revoked: false },
        data: { revoked: true },
      });
      if (count === 0) return null;
      const issued = await this.issueTokens(
        payload.sub,
        payload.email,
        payload.role,
        record.family,
        tx,
      );
      await tx.refreshToken.update({
        where: { id: record.id },
        data: { replacedById: issued.id },
      });
      return issued;
    });

    if (!next) {
      // Fora da transação, para que a revogação não seja desfeita pelo erro.
      await this.revokeFamily(record.family);
      this.logger.warn(`Reuso de refresh token, sessão revogada: ${payload.sub}`);
      throw new ForbiddenException("Refresh token reutilizado, sessão encerrada");
    }

    return next;
  }

  /**
   * Encerra a sessão: revoga a família do refresh token informado.
   *
   * @param refreshToken - Refresh token texto puro
   */
  async logout(refreshToken: string): Promise<void> {
    const stored = await this.findSession(refreshToken);
    if (stored) await this.revokeFamily(stored.record.family);
  }

  /** Localiza o registro de um refresh token com assinatura válida. */
  private async findSession(refreshToken: string) {
    let payload: RefreshPayload;
    try {
      payload = this.jwt.verify(refreshToken, {
        secret: this.config.get<string>("refreshTokenSecret") ?? "",
      }) as RefreshPayload;
    } catch {
      return null;
    }
    if (!payload.jti) return null;
    const record = await this.prisma.refreshToken.findUnique({ where: { id: payload.jti } });
    if (!record || !(await this.verifyPassword(refreshToken, record.tokenHash))) {
      return null;
    }
    return { record, payload };
  }

  private async revokeFamily(family: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { family, revoked: false },
      data: { revoked: true },
    });
  }
}
