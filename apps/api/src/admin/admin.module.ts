/**
 * Módulo do painel da instaladora.
 * Registra o AdminService e o AdminLeadsController para listagem e
 * atualização de leads. Requer autenticação e papel de vendedor ou admin.
 */

import { Module } from "@nestjs/common";
import { AdminService } from "./admin.service";
import { AdminLeadsController } from "./admin-leads.controller";

@Module({
  providers: [AdminService],
  controllers: [AdminLeadsController],
  exports: [AdminService],
})
export class AdminModule {}
