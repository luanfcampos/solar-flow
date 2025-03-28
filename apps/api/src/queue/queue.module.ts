/**
 * Módulo de fila.
 * Registra a conexão Redis e a fila de propostas (BullMQ) para a API.
 */

import { Module } from "@nestjs/common";
import { QueueService } from "./queue.service";
import { PrismaModule } from "../prisma/prisma.module";

@Module({
  imports: [PrismaModule],
  providers: [QueueService],
  exports: [QueueService],
})
export class QueueModule {}
