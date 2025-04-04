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
  Req,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from "@nestjs/swagger";
import { Response, Request } from "express";
import { AuthService } from "./auth.service";
import { LoginDto } from "./dto/login.dto";
import { RefreshDto } from "./dto/refresh.dto";
import { AuthResponseDto } from "./dto/auth-response.dto";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { RolesGuard } from "./guards/roles.guard";

const REFRESH_COOKIE = "refresh_token";

@Controller("auth")
@ApiTags("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("login")
  @ApiOperation({ summary: "Autentica usuário da instaladora" })
  @ApiBody({ type: LoginDto })
  @ApiResponse({ status: 200, description: "Access token emitido", type: AuthResponseDto })
  @ApiResponse({ status: 401, description: "Credenciais inválidas" })
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    const { accessToken, refreshToken } = await this.authService.login(
      dto.email,
      dto.password,
    );

    this.setRefreshCookie(res, refreshToken);

    return { accessToken, expiresIn: "15m" };
  }

  @Post("refresh")
  @ApiOperation({ summary: "Renova o access token via refresh token" })
  @ApiBody({ type: RefreshDto })
  @ApiResponse({ status: 200, description: "Novos tokens emitidos", type: AuthResponseDto })
  @ApiResponse({ status: 403, description: "Refresh token inválido ou reutilizado" })
  @HttpCode(200)
  async refresh(
    @Body() dto: RefreshDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    const { accessToken, refreshToken } = await this.authService.rotate(
      dto.refreshToken,
    );

    this.setRefreshCookie(res, refreshToken);

    return { accessToken, expiresIn: "15m" };
  }

  @Post("logout")
  @ApiOperation({ summary: "Encerra a sessão e revoga o refresh token" })
  @ApiBody({ type: RefreshDto })
  @ApiResponse({ status: 200, description: "Sessão encerrada" })
  @HttpCode(200)
  async logout(
    @Body() dto: RefreshDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ message: string }> {
    await this.authService.logout(dto.refreshToken);
    this.clearRefreshCookie(res);
    return { message: "Logout realizado com sucesso" };
  }

  private setRefreshCookie(res: Response, token: string): void {
    const isSecure = process.env["NODE_ENV"] === "production";
    res.cookie(REFRESH_COOKIE, token, {
      httpOnly: true,
      secure: isSecure,
      sameSite: isSecure ? "lax" : "lax",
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
