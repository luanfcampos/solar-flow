/**
 * Serviço do painel da instaladora.
 * Lista leads com busca, filtro de status e paginação, e permite mudar o
 * status de um lead (novo, contatado, proposta enviada, fechado).
 */

import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { removeProposalFiles } from "./retention-files";
import { PrismaService } from "../prisma/prisma.service";
import { ListLeadsQueryDto } from "./dto/list-leads-query.dto";
import { UpdateLeadStatusDto } from "./dto/update-lead-status.dto";
import { AuditService } from "./audit.service";
import type { StaffUser } from "../auth/decorators/current-user.decorator";

@Injectable()
export class AdminService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AdminService.name);
  private retentionTimer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Aplica a retenção ao iniciar e uma vez por dia. */
  onModuleInit(): void {
    if (process.env["NODE_ENV"] === "test") return;
    const run = (): void => {
      this.enforceLeadRetention().catch((err: unknown) =>
        this.logger.error(`Falha na rotina de retenção: ${String(err)}`),
      );
    };
    run();
    this.retentionTimer = setInterval(run, 24 * 60 * 60 * 1000);
    this.retentionTimer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.retentionTimer);
  }

  /**
   * Lista leads com busca por texto, filtro de status e paginação.
   *
   * @param dto - Parâmetros de consulta
   * @returns Página de leads com total para paginação
   */
  async listLeads(dto: ListLeadsQueryDto): Promise<{
    items: Array<{
      id: string;
      name: string;
      email: string;
      phone: string;
      consent: boolean;
      consentAt: Date;
      consentVersion: string;
      status: string;
      retentionUntil: Date;
      createdAt: Date;
      updatedAt: Date;
      proposalCount: number;
      proposals: Array<{ id: string; status: string; emailStatus: string }>;
    }>;
    total: number;
    page: number;
    pageSize: number;
  }> {
    const page = Math.max(dto.page ?? 1, 1);
    const pageSize = Math.min(Math.max(dto.pageSize ?? 10, 1), 100);
    const skip = (page - 1) * pageSize;

    const where: Record<string, unknown> = {};

    if (dto.search) {
      const search = dto.search.trim();
      (where as Record<string, unknown>)["OR"] = [
        { name: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { phone: { contains: search, mode: "insensitive" } },
      ];
    }

    if (dto.status) {
      (where as Record<string, unknown>)["status"] = String(dto.status);
    }

    const [leads, total] = await this.prisma.$transaction([
      this.prisma.lead.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: "desc" },
        include: {
          _count: { select: { proposals: true } },
          proposals: { select: { id: true, status: true, emailStatus: true }, orderBy: { createdAt: "desc" } },
        },
      }),
      this.prisma.lead.count({ where }),
    ]);

    return {
      items: leads.map((lead) => ({
        id: lead.id,
        name: lead.name,
        email: lead.email,
        phone: lead.phone,
        consent: lead.consent,
        consentAt: lead.consentAt!,
        consentVersion: lead.consentVersion,
        status: lead.status,
        retentionUntil: lead.retentionUntil,
        createdAt: lead.createdAt,
        updatedAt: lead.updatedAt,
        proposalCount: lead._count.proposals,
        proposals: lead.proposals,
      })),
      total,
      page,
      pageSize,
    };
  }

  /**
   * Atualiza o status de um lead.
   *
   * @param id - UUID do lead
   * @param dto - Novo status
   * @returns Lead atualizado
   */
  async updateLeadStatus(
    id: string,
    dto: UpdateLeadStatusDto,
    actor: StaffUser,
  ): Promise<{ id: string; status: string }> {
    const lead = await this.prisma.lead.findUnique({ where: { id } });
    if (!lead) {
      throw new NotFoundException(`Lead with id "${id}" not found`);
    }

    const updated = await this.prisma.lead.update({
      where: { id },
      data: { status: dto.status },
    });

    await this.audit.logEvent({
      type: "lead_status",
      actorRole: actor.role,
      actorId: actor.sub,
      targetType: "lead",
      targetId: id,
      summary: `Status alterado para ${updated.status}`,
    });

    return { id: updated.id, status: updated.status };
  }

  /**
   * Rotina de retenção de leads: remove leads acima do prazo de retenção
   * (retentionUntil), suas propostas e os arquivos com dados pessoais.
   * Política de demo: 12 meses.
   *
   * @returns Quantidade de leads removidos
   */
  async enforceLeadRetention(): Promise<{ removedLeads: number }> {
    const now = new Date();
    const expired = await this.prisma.lead.findMany({
      where: { retentionUntil: { lt: now } },
      select: { id: true, email: true, proposals: { select: { id: true } } },
    });

    // Arquivos primeiro: se falharem, a próxima execução tenta de novo.
    await removeProposalFiles(
      expired.flatMap((lead) => lead.proposals.map((proposal) => proposal.id)),
      expired.map((lead) => lead.email),
    );
    const expiredLeadIds = expired.map((l) => l.id);
    if (expiredLeadIds.length) {
      await this.prisma.proposal.deleteMany({
        where: { leadId: { in: expiredLeadIds } },
      });
    }

    const removed = await this.prisma.lead.deleteMany({
      where: { id: { in: expiredLeadIds } },
    });

    if (removed.count) await this.audit.logEvent({
      type: "lead_expired",
      actorRole: "system",
      targetType: "lead",
      summary: `${removed.count} leads expirados removidos por retenção (${new Date().toISOString()})`,
    });

    return { removedLeads: removed.count };
  }
}
