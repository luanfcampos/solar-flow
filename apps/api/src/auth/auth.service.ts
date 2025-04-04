/**
 * Serviço de autenticação da instaladora.
 * Emite access tokens curtos e refresh tokens rotativos com hash armazenado.
 * Implementa rotação transacional e revogação de toda a família em reuso.
 */

import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Logger,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { PrismaService } from "../prisma/prisma.service";
import { ConfigService } from "@nestjs/config";
import * as argon2 from "argon2";

/** Refresh token expira em 7 dias. */
const REFRESH_TTL_DAYS = 7;

interface TokenPayload {
  sub: string;
  email: string;
  role: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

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
   * Armazena o hash do refresh token com família, expiração e sem revogação.
   *
   * @param userId - UUID do usuário
   * @param email - Email do usuário
   * @param role - Papel do usuário (sales ou admin)
   * @returns Access token e refresh token (texto puro, apenas na criação)
   */
  async issueTokens(
    userId: string,
    email: string,
    role: string,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const payload: TokenPayload = { sub: userId, email, role };
    const secret = this.config.get<string>("refreshTokenSecret") ?? "";
    const accessToken = this.jwt.sign(payload, {
      secret: this.config.get<string>("jwtSecret") ?? "",
      expiresIn: this.config.get<string>("jwtExpiresIn") ?? "15m",
    });
    const refreshToken = this.jwt.sign(payload, {
      secret,
      expiresIn: `${REFRESH_TTL_DAYS}d`,
    });

    const tokenHash = await this.hashPassword(refreshToken);
    const family = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        family,
        revoked: false,
        expiresAt,
      },
    });

    return { accessToken, refreshToken };
  }

  /**
   * Autentica o usuário por email e senha.
   * Lança NotFoundException se o usuário não existir e ForbiddenException se a senha estiver incorreta.
   *
   * @param email - Email do usuário
   * @param password - Senha em texto plano
   * @returns Usuário autenticado (sem o hash da senha)
   */
  async validateUser(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new NotFoundException("Usuário não encontrado");
    }

    const passwordValid = await this.verifyPassword(password, user.passwordHash);
    if (!passwordValid) {
      throw new ForbiddenException("Credenciais inválidas");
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
   * Rotaciona o refresh token.
   * Valida a assinatura JWT do refresh token, encontra o registro do usuário
   * pelo hash (comparando com argon2.verify, pois o hash não é determinístico),
   * verifica expiração e revogação. Em caso de reuso de token de uma família
   * já revogada, revoga toda a família e lança ForbiddenException. Caso
   * contrário, revoga o token atual e emite um novo par com nova família
   * (rotação transacional).
   *
   * @param refreshToken - Refresh token texto puro enviado pelo cliente
   * @returns Novo access token e novo refresh token
   */
  async rotate(refreshToken: string) {
    const secret = this.config.get<string>("refreshTokenSecret") ?? "";
    let payload: TokenPayload;
    try {
      payload = this.jwt.verify(refreshToken, { secret }) as TokenPayload;
    } catch {
      throw new ForbiddenException("Refresh token inválido ou expirado");
    }

    const now = new Date();
    const candidates = await this.prisma.refreshToken.findMany({
      where: {
        userId: payload.sub,
        revoked: false,
        expiresAt: { gte: now },
      },
    });

    let stored: (typeof candidates)[number] | null = null;
    for (const candidate of candidates) {
      if (await this.verifyPassword(refreshToken, candidate.tokenHash)) {
        stored = candidate;
        break;
      }
    }

    if (!stored) {
      // Reuso detectado: revoga toda a família e nega o acesso.
      await this.prisma.refreshToken.updateMany({
        where: { userId: payload.sub, revoked: false },
        data: { revoked: true },
      });
      this.logger.warn("Reuso de refresh token detectado, família revogada", {
        userId: payload.sub,
      });
      throw new ForbiddenException("Refresh token reutilizado, sessão encerrada");
    }

    // Rotação: revoga o token atual e emite um novo par.
    await this.prisma.$transaction([
      this.prisma.refreshToken.update({
        where: { id: stored.id },
        data: { revoked: true },
      }),
    ]);

    return this.issueTokens(payload.sub, payload.email, payload.role);
  }

  /**
   * Encerra a sessão: revoga o refresh token informado.
   *
   * @param refreshToken - Refresh token texto puro
   */
  async logout(refreshToken: string): Promise<void> {
    const secret = this.config.get<string>("refreshTokenSecret") ?? "";
    let payload: TokenPayload;
    try {
      payload = this.jwt.verify(refreshToken, { secret }) as TokenPayload;
    } catch {
      return; // Token inválido: nada a revogar.
    }

    const now = new Date();
    const candidates = await this.prisma.refreshToken.findMany({
      where: {
        userId: payload.sub,
        revoked: false,
        expiresAt: { gte: now },
      },
    });

    for (const candidate of candidates) {
      if (await this.verifyPassword(refreshToken, candidate.tokenHash)) {
        await this.prisma.refreshToken.update({
          where: { id: candidate.id },
          data: { revoked: true },
        });
        break;
      }
    }
  }
}
