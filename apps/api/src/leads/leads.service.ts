/**
 * Service de leads.
 * Cria lead e proposta (status pending) de forma atômica em uma transação.
 * A proposta ainda não é entregue; a entrega é feita pelo worker da BullMQ.
 */

import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateLeadDto } from "./dto/create-lead.dto";
import { CreateLeadResponseDto, LeadDto } from "./dto/lead.dto";

@Injectable()
export class LeadsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Cria um lead com consentimento e a proposta associada em status pending.
   * Toda a gravação é atômica: se falhar, nada fica persistido.
   *
   * @param dto - Dados validados do lead
   * @returns Lead e proposta criados
   */
  async create(dto: CreateLeadDto): Promise<CreateLeadResponseDto> {
    const now = new Date();
    const retentionUntil = new Date(
      now.getTime() + 365 * 24 * 60 * 60 * 1000,
    ); // política de demo: 12 meses

    const result = await this.prisma.$transaction(async (tx) => {
      const lead = await tx.lead.create({
        data: {
          name: dto.name,
          email: dto.email,
          phone: dto.phone,
          consent: dto.consent,
          consentAt: now,
          consentVersion: dto.consentVersion,
          status: "new",
          retentionUntil,
        },
      });

      const proposal = await tx.proposal.create({
        data: {
          leadId: lead.id,
          status: "pending",
          object: "SolarFlow proposta de simulação fotovoltaica",
          idempotencyKey: crypto.randomUUID(),
        },
      });

      return { lead, proposal };
    });

    return this.toResponse(result.lead, result.proposal);
  }

  private toResponse(
    lead: {
      id: string;
      name: string;
      email: string;
      phone: string;
      consent: boolean;
      consentAt: Date | null;
      consentVersion: string;
      status: string;
      retentionUntil: Date;
      createdAt: Date;
    },
    proposal: { id: string; status: string; idempotencyKey: string },
  ): CreateLeadResponseDto {
    const leadDto: LeadDto = {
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
    };
    return {
      lead: leadDto,
      proposal: {
        id: proposal.id,
        status: proposal.status,
        idempotencyKey: proposal.idempotencyKey,
      },
    };
  }
}
