/**
 * Módulo de leads.
 * Registra pedidos de proposta com consentimento, aplica rate limit por IP na
 * criação e cria a proposta associada em status pending.
 */

import { MiddlewareConsumer, Module, NestModule, RequestMethod } from "@nestjs/common";
import { LeadsController } from "./leads.controller";
import { LeadsService } from "./leads.service";
import { PrismaModule } from "../prisma/prisma.module";
import { RateLimiterMiddleware } from "../common/rate-limiter/rate-limiter.middleware";
import { RateLimiterService } from "../common/rate-limiter/rate-limiter.service";
import { QueueModule } from "../queue/queue.module";
import { TurnstileModule } from "../turnstile/turnstile.module";

@Module({
  imports: [PrismaModule, QueueModule, TurnstileModule],
  controllers: [LeadsController],
  providers: [LeadsService, RateLimiterService],
})
export class LeadsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(RateLimiterMiddleware)
      .forRoutes({ path: "leads", method: RequestMethod.POST });
  }
}
