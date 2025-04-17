/**
 * Controller de jobs falhados do painel da instaladora.
 * Expõe GET /v1/admin/jobs/failed para inspecionar falhas sanitizadas e
 * POST /v1/admin/jobs/{id}/retry para reprocessar uma falha.
 * Somente admin pode acessar esses endpoints.
 */

import {
  Controller,
  Get,
  NotFoundException,
  Post,
  Param,
  UseGuards,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from "@nestjs/swagger";
import { QueueService } from "../queue/queue.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { Roles } from "../auth/decorators/roles.decorator";
import { CurrentUser, type StaffUser } from "../auth/decorators/current-user.decorator";
import { AuditService } from "./audit.service";

@Controller("admin/jobs")
@ApiTags("admin-jobs")
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminJobsController {
  constructor(
    private readonly queueService: QueueService,
    private readonly audit: AuditService,
  ) {}

  @Get("failed")
  @Roles("admin")
  @ApiOperation({ summary: "Lista jobs falhados para inspeção e auditoria" })
  @ApiResponse({ status: 200, description: "Lista de jobs falhados sanitizados" })
  @ApiResponse({ status: 401, description: "Não autenticado" })
  @ApiResponse({ status: 403, description: "Papel insuficiente" })
  async getFailed() {
    return this.queueService.getFailedJobs();
  }

  @Post(":id/retry")
  @Roles("admin")
  @ApiOperation({ summary: "Reprocessa um job falhado (somente admin)" })
  @ApiParam({ name: "id", type: String, description: "ID do job falhado" })
  @ApiResponse({ status: 200, description: "Job reenfileirado com sucesso" })
  @ApiResponse({ status: 401, description: "Não autenticado" })
  @ApiResponse({ status: 403, description: "Papel insuficiente" })
  @ApiResponse({ status: 404, description: "Job não encontrado ou não está em falha" })
  async retry(@Param("id") id: string, @CurrentUser() user: StaffUser) {
    const retried = await this.queueService.retryFailedJob(id);
    if (!retried) {
      throw new NotFoundException(`Job "${id}" não encontrado ou não está em estado de falha`);
    }
    await this.audit.logEvent({
      type: "job_retried",
      actorRole: user.role,
      actorId: user.sub,
      targetType: "job",
      targetId: id,
      summary: "Job reenfileirado manualmente",
    });
    return { id, retried: true };
  }
}
