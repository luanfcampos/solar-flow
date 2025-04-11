/**
 * Rate limiter por IP baseado em Redis (janela fixa).
 * Protege endpoints públicos (ex: pedido de proposta) contra abuso e tiros de
 * requisição. A janela e o limite são configuráveis por variável de ambiente.
 */

import { Injectable, OnModuleDestroy, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetIn: number;
}

@Injectable()
export class RateLimiterService implements OnModuleDestroy {
  private readonly logger = new Logger(RateLimiterService.name);
  private readonly redis: Redis;
  private readonly windowSeconds: number;
  private readonly maxRequests: number;
  private readonly keyPrefix = "solarflow:rate_limit:";

  constructor(private readonly configService: ConfigService) {
    this.windowSeconds = Number(this.configService.get("RATE_LIMIT_WINDOW_SECONDS") ?? "60");
    this.maxRequests = Number(this.configService.get("RATE_LIMIT_MAX_REQUESTS") ?? "10");
    this.redis = new Redis(
      (this.configService.get<string>("redisUrl") ??
        "redis://localhost:6379") as string,
    );
  }

  /**
   * Consome uma cota para o IP informado. Retorna se a requisição é permitida.
   * Em caso de falha do Redis, falha aberto (permite) para não indisponibilizar
   * o endpoint quando o cache estiver indisponível.
   */
  async consume(ip: string): Promise<RateLimitResult> {
    const key = `${this.keyPrefix}${ip}`;
    let count: number;
    try {
      count = await this.redis.incr(key);
      if (count === 1) {
        await this.redis.expire(key, this.windowSeconds);
      }
      const ttl = await this.redis.ttl(key);
      return {
        allowed: count <= this.maxRequests,
        limit: this.maxRequests,
        remaining: Math.max(0, this.maxRequests - count),
        resetIn: ttl > 0 ? ttl : this.windowSeconds,
      };
    } catch (err) {
      this.logger.warn(`Rate limiter indisponível para IP ${ip}, falha aberta: ${err}`);
      return {
        allowed: true,
        limit: this.maxRequests,
        remaining: this.maxRequests,
        resetIn: this.windowSeconds,
      };
    }
  }

  /** Devolve uma cota consumida, quando a requisição não deve contar. */
  async refund(ip: string): Promise<void> {
    try {
      await this.redis.decr(`${this.keyPrefix}${ip}`);
    } catch (err) {
      this.logger.warn(`Rate limiter indisponível: ${err}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }
}
