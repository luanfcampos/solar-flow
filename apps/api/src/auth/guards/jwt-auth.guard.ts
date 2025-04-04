/**
 * Guard de autenticação JWT.
 * Extrai o access token do cabeçalho Authorization (Bearer), verifica a
 * assinatura com o JwtService e anexa o usuário ao request.
 * Rotas protegidas retornam 401 quando não há token válido.
 */

import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import type { Request } from "express";

interface TokenPayload {
  sub: string;
  email: string;
  role: string;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly logger = new Logger(JwtAuthGuard.name);

  constructor(private readonly jwt: JwtService, private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const token = this.extractToken(request);

    if (!token) {
      throw new UnauthorizedException("Access token não informado");
    }

    try {
      const payload = this.jwt.verify<TokenPayload>(token, {
        secret: this.config.get<string>("jwtSecret") ?? "",
      });
      request.user = payload;
    } catch {
      this.logger.warn("Access token inválido ou expirado");
      throw new UnauthorizedException("Access token inválido ou expirado");
    }

    return true;
  }

  private extractToken(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(" ") ?? [];
    return type === "Bearer" ? token : undefined;
  }
}
