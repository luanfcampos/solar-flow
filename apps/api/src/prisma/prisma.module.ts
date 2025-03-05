/**
 * Prisma module.
 * Provides the PrismaService as a global-ish provider for database access.
 */

import { Module, Global } from "@nestjs/common";
import { PrismaService } from "./prisma.service";

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
