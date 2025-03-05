/**
 * Prisma service.
 * Provides a single PrismaClient instance for the NestJS application,
 * handling module lifecycle (onModuleInit/onModuleDestroy).
 */

import type {
  INestApplication,
  OnModuleDestroy,
  OnModuleInit} from "@nestjs/common";
import {
  Injectable
} from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /**
   * Enables shutdown hooks for graceful disconnection on process exit.
   * Call this in main.ts bootstrap before app.listen.
   */
  enableShutdownHooks(app: INestApplication): void {
    process.on("beforeExit", () => {
      void app.close();
    });
  }
}
