/**
 * Serviço de auditoria. Os eventos ficam no banco e NÃO contêm dados pessoais:
 * apenas identificadores, tipo, papel de quem agiu e um resumo.
 */

import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export interface AuditEntry {
  type: string; // lead_status, proposal_accessed, lead_expired, job_retried, assumption_published
  actorRole: string; // sales, admin ou system
  actorId?: string;
  targetType: string; // lead, proposal, job, assumption
  targetId?: string;
  summary: string;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Uma falha de auditoria é registrada em log e não desfaz a ação concluída. */
  async logEvent(entry: AuditEntry): Promise<void> {
    try {
      await this.prisma.auditEvent.create({ data: entry });
    } catch (err) {
      this.logger.error(`Falha ao gravar auditoria ${entry.type}: ${String(err)}`);
    }
  }

  /** Os cem eventos mais recentes. */
  getEvents() {
    return this.prisma.auditEvent.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  }
}
