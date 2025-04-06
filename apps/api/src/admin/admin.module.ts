/**
 * Módulo do painel da instaladora.
 * Registra o AdminService e o AdminLeadsController para listagem e
 * atualização de leads. Requer autenticação e papel de vendedor ou admin.
 */

import { Module } from "@nestjs/common";
import { AdminService } from "./admin.service";
import { AdminLeadsController } from "./admin-leads.controller";
import { AssumptionsService } from "./assumptions.service";
import { AssumptionsController } from "./assumptions.controller";
import { AdminJobsController } from "./admin-jobs.controller";
import { AdminRetentionController } from "./admin-retention.controller";
import { QueueModule } from "../queue/queue.module";
import { AuditModule } from "./audit.module";

@Module({
  imports: [QueueModule, AuditModule],
  providers: [AdminService, AssumptionsService],
  controllers: [
    AdminLeadsController,
    AssumptionsController,
    AdminJobsController,
    AdminRetentionController,
  ],
  exports: [AdminService, AssumptionsService],
})
export class AdminModule {}
