/**
 * Service de leads.
 * Cria lead e proposta (status pending) de forma atômica em uma transação.
 * A proposta ainda não é entregue; a entrega é feita pelo worker da BullMQ.
 */

import { Injectable, ConflictException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { createHash, randomUUID } from "crypto";
import { CreateLeadDto } from "./dto/create-lead.dto";
import { CreateLeadResponseDto, LeadDto } from "./dto/lead.dto";

@Injectable()
export class LeadsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Cria um lead com consentimento e a proposta associada em status pending.
   * Suporta idempotência via idempotencyKey: mesma chave + mesmo corpo reproduz
   * a proposta já existente; mesma chave + corpo diferente falha com 409.
   * Toda a gravação é atômica: se falhar, nada fica persistido.
   *
   * @param dto - Dados validados do lead
   * @param idempotencyKey - Chave idempotente opcional (cabeçalho Idempotency-Key)
   * @returns Lead e proposta criados (ou existentes, em caso de reprodução)
   */
  async create(
    dto: CreateLeadDto,
    idempotencyKey?: string,
  ): Promise<CreateLeadResponseDto> {
    const bodyHash = this.hashBody(dto);

    if (idempotencyKey) {
      const existing = await this.prisma.proposal.findUnique({
        where: { idempotencyKey },
        include: { lead: true },
      });
      if (existing) {
        if (existing.bodyHash === bodyHash) {
          // Mesma chave + mesmo corpo: reproduz o pedido existente.
          return this.toResponse(existing.lead, existing);
        }
        // Mesma chave + corpo diferente: conflita.
        throw new ConflictException(
          "Idempotency key already used with a different request body",
        );
      }
    }

    const now = new Date();
    const retentionUntil = new Date(
      now.getTime() + 365 * 24 * 60 * 60 * 1000,
    ); // política de demo: 12 meses

    const key = idempotencyKey ?? randomUUID();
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
          idempotencyKey: key,
          bodyHash,
        },
      });

      return { lead, proposal };
    });

    return this.toResponse(result.lead, result.proposal);
  }

  private hashBody(dto: CreateLeadDto): string {
    const payload = {
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      consent: dto.consent,
      consentVersion: dto.consentVersion,
    };
    return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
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
