/**
 * Módulo de autenticação.
 * Configura o JwtModule com secret e expiração do access token,
 * e registra o AuthService e o AuthController.
 */

import type { JwtSignOptions } from "@nestjs/jwt";
import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { AuthService } from "./auth.service";
import { AuthController } from "./auth.controller";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { RateLimiterService } from "../common/rate-limiter/rate-limiter.service";

@Module({
  imports: [
    ConfigModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      global: true,
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>("jwtSecret") ?? "",
        signOptions: {
          expiresIn: (configService.get<string>("jwtExpiresIn") ?? "15m") as JwtSignOptions["expiresIn"],
        },
      }),
      inject: [ConfigService],
    }),
  ],
  providers: [AuthService, JwtAuthGuard, RateLimiterService],
  controllers: [AuthController],
  exports: [AuthService, JwtAuthGuard],
})
export class AuthModule {}
