/**
 * Módulo de auditoria.
 * Fornece o AuditService para registro de eventos do sistema sem dados pessoais.
 */

import { Module } from "@nestjs/common";
import { AuditService } from "./audit.service";

@Module({
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
