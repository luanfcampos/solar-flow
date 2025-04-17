/**
 * Controller do painel da instaladora.
 * Expõe GET e PATCH /v1/admin/leads para listar e atualizar leads.
 * Requer autenticação (JWT) e papel de vendedor ou admin.
 */

import {
  Controller,
  Get,
  Patch,
  Body,
  Param,
  UseGuards,
  Query,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse } from "@nestjs/swagger";
import { AdminService } from "./admin.service";
import { ListLeadsQueryDto } from "./dto/list-leads-query.dto";
import { UpdateLeadStatusDto } from "./dto/update-lead-status.dto";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { CurrentUser, type StaffUser } from "../auth/decorators/current-user.decorator";

@Controller("admin/leads")
@ApiTags("admin-leads")
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminLeadsController {
  constructor(private readonly adminService: AdminService) {}

  @Get()
  @ApiOperation({ summary: "Lista leads com busca, filtro e paginação" })
  @ApiResponse({ status: 200, description: "Página de leads" })
  @ApiResponse({ status: 401, description: "Não autenticado" })
  @ApiResponse({ status: 403, description: "Papel insuficiente" })
  list(@Query() dto: ListLeadsQueryDto) {
    return this.adminService.listLeads(dto);
  }

  @Patch(":id/status")
  @ApiOperation({ summary: "Atualiza o status de um lead" })
  @ApiResponse({ status: 200, description: "Status atualizado" })
  @ApiResponse({ status: 401, description: "Não autenticado" })
  @ApiResponse({ status: 403, description: "Papel insuficiente" })
  @ApiResponse({ status: 404, description: "Lead não encontrado" })
  async updateStatus(
    @Param("id") id: string,
    @Body() dto: UpdateLeadStatusDto,
    @CurrentUser() user: StaffUser,
  ) {
    return this.adminService.updateLeadStatus(id, dto, user);
  }
}
