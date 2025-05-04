/**
 * Middleware de rate limit por IP.
 * Aplica o RateLimiterService nas rotas configuradas e retorna 429 quando o
 * IP excede o limite da janela, com cabeçalhos RateLimit-* para o cliente.
 */

import { Injectable, NestMiddleware, Logger } from "@nestjs/common";
import { Request, Response, NextFunction } from "express";
import { RateLimiterService } from "./rate-limiter.service";

@Injectable()
export class RateLimiterMiddleware implements NestMiddleware {
  private readonly logger = new Logger(RateLimiterMiddleware.name);

  constructor(private readonly rateLimiter: RateLimiterService) {}

  async use(req: Request, res: Response, next: NextFunction): Promise<void> {
    const ip = req.ip ?? "unknown";
    const result = await this.rateLimiter.consume(ip);

    res.setHeader("RateLimit-Limit", String(result.limit));
    res.setHeader("RateLimit-Remaining", String(result.remaining));
    res.setHeader("RateLimit-Reset", String(result.resetIn));

    if (!result.allowed) {
      this.logger.warn(`Limite de taxa excedido em ${req.method} ${req.baseUrl}`);
      res.status(429).json({
        statusCode: 429,
        error: "Too Many Requests",
        message: "Limite de requisições por IP excedido. Tente novamente mais tarde.",
      });
      return;
    }

    next();
  }
}
