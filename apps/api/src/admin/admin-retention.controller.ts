/**
 * Controller de retenção de leads do painel da instaladora.
 * Expõe POST /v1/admin/retention/expire-leads para executar a rotina mensal
 * de exclusão de leads acima do prazo de retenção (12 meses na política de demo).
 * Somente admin pode acessar.
 */

import {
  Controller,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse } from "@nestjs/swagger";
import { AdminService } from "./admin.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { Roles } from "../auth/decorators/roles.decorator";

@Controller("admin/retention")
@ApiTags("admin-retention")
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminRetentionController {
  constructor(private readonly adminService: AdminService) {}

  @Post("expire-leads")
  @Roles("admin")
  @ApiOperation({
    summary:
      "Executa a rotina de retenção: exclui leads acima do prazo de retenção",
    description:
      "Remove leads cuja data de retenção (retentionUntil) já expirou e anonimiza "
      + "dados pessoais residuais. Política de demo: 12 meses.",
  })
  @ApiResponse({ status: 200, description: "Rotina executada com quantidade removida" })
  @ApiResponse({ status: 401, description: "Não autenticado" })
  @ApiResponse({ status: 403, description: "Papel insuficiente" })
  async expireLeads() {
    return this.adminService.enforceLeadRetention();
  }
}
