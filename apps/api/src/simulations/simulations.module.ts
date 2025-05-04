/**
 * Simulations module.
 * Groups the simulations provider and controller and limits creation per IP.
 */

import { MiddlewareConsumer, Module, NestModule, RequestMethod } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaModule } from "../prisma/prisma.module";
import { SimulationsController } from "./simulations.controller";
import { SimulationsService } from "./simulations.service";
import { RateLimiterMiddleware } from "../common/rate-limiter/rate-limiter.middleware";
import { RateLimiterService } from "../common/rate-limiter/rate-limiter.service";

@Module({
  imports: [PrismaModule],
  controllers: [SimulationsController],
  providers: [
    SimulationsService,
    {
      provide: RateLimiterService,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new RateLimiterService(config, {
          prefix: "simulations:",
          maxRequests: Number(config.get("SIMULATION_RATE_LIMIT_MAX_REQUESTS") ?? "60"),
        }),
    },
  ],
  exports: [SimulationsService],
})
export class SimulationsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(RateLimiterMiddleware)
      .forRoutes({ path: "simulations", method: RequestMethod.POST });
  }
}
