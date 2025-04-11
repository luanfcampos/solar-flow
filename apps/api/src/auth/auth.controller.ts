/**
 * Controller de autenticação.
 * Expõe POST /v1/auth/login, /refresh e /logout.
 * O refresh token é enviado e recebido via cookie httpOnly.
 */

import {
  Controller,
  Post,
  Body,
  Res,
  Get,
  UseGuards,
  HttpCode,
  HttpException,
  Req,
  ForbiddenException,
  UnauthorizedException,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from "@nestjs/swagger";
import { Response, Request } from "express";
import { AuthService } from "./auth.service";
import { LoginDto } from "./dto/login.dto";
import { AuthResponseDto } from "./dto/auth-response.dto";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { RolesGuard } from "./guards/roles.guard";
import { ConfigService } from "@nestjs/config";
import { RateLimiterService } from "../common/rate-limiter/rate-limiter.service";

const REFRESH_COOKIE = "refresh_token";

function readRefreshCookie(request: Request): string | undefined {
  const prefix = `${REFRESH_COOKIE}=`;
  return request.headers.cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}

@Controller("auth")
@ApiTags("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly rateLimiter: RateLimiterService,
    private readonly config: ConfigService,
  ) {}

  @Post("login")
  @ApiOperation({ summary: "Autentica usuário da instaladora" })
  @ApiBody({ type: LoginDto })
  @ApiResponse({ status: 200, description: "Access token emitido", type: AuthResponseDto })
  @ApiResponse({ status: 401, description: "Credenciais inválidas" })
  @ApiResponse({ status: 429, description: "Muitas tentativas sem sucesso" })
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    // A cota é consumida antes e devolvida no sucesso: só falhas contam.
    const key = `login:${request.ip ?? "unknown"}`;
    const { allowed } = await this.rateLimiter.consume(key);
    if (!allowed) {
      throw new HttpException("Muitas tentativas. Tente novamente em instantes.", 429);
    }
    const { accessToken, refreshToken } = await this.authService.login(
      dto.email,
      dto.password,
    );
    await this.rateLimiter.refund(key);

    this.setRefreshCookie(res, refreshToken);

    return { accessToken, expiresIn: "15m" };
  }

  @Post("refresh")
  @ApiOperation({ summary: "Renova o access token via cookie de refresh" })
  @ApiResponse({ status: 200, description: "Novos tokens emitidos", type: AuthResponseDto })
  @ApiResponse({ status: 401, description: "Cookie ausente" })
  @ApiResponse({ status: 403, description: "Origem ou refresh token inválido" })
  @HttpCode(200)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    this.assertAllowedOrigin(request);
    const token = readRefreshCookie(request);
    if (!token) throw new UnauthorizedException("Sessão ausente");

    const { accessToken, refreshToken } = await this.authService.rotate(token);
    this.setRefreshCookie(res, refreshToken);

    return { accessToken, expiresIn: "15m" };
  }

  @Post("logout")
  @ApiOperation({ summary: "Encerra a sessão e revoga o refresh token" })
  @ApiResponse({ status: 200, description: "Sessão encerrada" })
  @ApiResponse({ status: 403, description: "Origem não permitida" })
  @HttpCode(200)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ message: string }> {
    this.assertAllowedOrigin(request);
    const token = readRefreshCookie(request);
    if (token) await this.authService.logout(token);
    this.clearRefreshCookie(res);
    return { message: "Logout realizado com sucesso" };
  }

  /** Proteção contra CSRF: navegadores enviam Origin em todo POST. */
  private assertAllowedOrigin(request: Request): void {
    const origin = request.headers.origin;
    const allowed = this.config.get<string[]>("allowedOrigins") ?? [];
    if (origin && !allowed.includes(origin)) {
      throw new ForbiddenException("Origem não permitida");
    }
  }

  private setRefreshCookie(res: Response, token: string): void {
    const isSecure = process.env["NODE_ENV"] === "production";
    res.cookie(REFRESH_COOKIE, token, {
      httpOnly: true,
      secure: isSecure,
      sameSite: "lax",
      path: "/v1/auth",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE, {
      httpOnly: true,
      path: "/v1/auth",
    });
  }

  @Get("me")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiOperation({ summary: "Retorna o usuário autenticado" })
  @ApiResponse({ status: 200, description: "Dados do usuário logado" })
  @ApiResponse({ status: 401, description: "Não autenticado" })
  @ApiResponse({ status: 403, description: "Papel insuficiente" })
  me(@Req() request: Request & { user?: { sub: string; email: string; role: string } }) {
    const user = request.user!;
    return { id: user.sub, email: user.email, role: user.role };
  }
}
