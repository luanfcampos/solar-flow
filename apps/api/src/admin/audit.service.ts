/**
 * Serviço de auditoria.
 * Armazena eventos do sistema em memória para inspeção administrativa.
 * Os eventos NÃO contêm dados pessoais (nomes, e-mails, telefones, coordenadas).
 * Apenas IDs ofuscados, tipo de evento, timestamp e resumo da ação.
 */

import { Injectable } from "@nestjs/common";

export interface AuditEvent {
  id: string;
  type: string; // lead_created, proposal_sent, lead_expired, job_retried, assumption_published
  actorRole: string; // sales ou admin
  actorId?: string; // ID ofuscado do usuário
  targetType: string; // lead, proposal, job, assumption
  targetId?: string; // ID ofuscado do alvo
  summary: string; // descrição legível sem dados pessoais
  createdAt: Date;
}

@Injectable()
export class AuditService {
  private readonly events: AuditEvent[] = [];
  private readonly MAX_EVENTS = 1000;

  /**
   * Registra um evento de auditoria sem dados pessoais.
   */
  logEvent(params: {
    type: string;
    actorRole: string;
    actorId?: string;
    targetType: string;
    targetId?: string;
    summary: string;
  }): void {
    const event: AuditEvent = {
      id: crypto.randomUUID(),
      type: params.type,
      actorRole: params.actorRole,
      actorId: params.actorId,
      targetType: params.targetType,
      targetId: params.targetId,
      summary: params.summary,
      createdAt: new Date(),
    };
    this.events.push(event);
    if (this.events.length > this.MAX_EVENTS) {
      this.events.shift();
    }
  }

  /**
   * Retorna os eventos de auditoria mais recentes (máximo 100).
   * Sem dados pessoais.
   */
  getEvents(): AuditEvent[] {
    return [...this.events]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 100);
  }
}
