/**
 * Controller de auditoria do painel da instaladora.
 * Expõe GET /v1/admin/audit para inspecionar eventos de auditoria sem
 * dados pessoais. Somente admin pode acessar.
 */

import {
  Controller,
  Get,
  UseGuards,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse } from "@nestjs/swagger";
import { AuditService } from "./audit.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { Roles } from "../auth/decorators/roles.decorator";

@Controller("admin/audit")
@ApiTags("admin-audit")
@UseGuards(JwtAuthGuard, RolesGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @Roles("admin", "sales")
  @ApiOperation({ summary: "Lista eventos de auditoria (sem dados pessoais)" })
  @ApiResponse({ status: 200, description: "Eventos de auditoria" })
  @ApiResponse({ status: 401, description: "Não autenticado" })
  @ApiResponse({ status: 403, description: "Papel insuficiente" })
  getEvents() {
    return this.auditService.getEvents().then((events) => ({ events }));
  }
}
