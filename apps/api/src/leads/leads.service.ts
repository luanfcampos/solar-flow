/**
 * Service de leads.
 * Cria lead e proposta (status pending) de forma atômica em uma transação.
 * A proposta ainda não é entregue; a entrega é feita pelo worker da BullMQ.
 */

import { Injectable, ConflictException, Logger, ForbiddenException, BadRequestException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { createHash, randomUUID } from "crypto";
import { CreateLeadDto } from "./dto/create-lead.dto";
import { CreateLeadResponseDto, LeadDto } from "./dto/lead.dto";
import { QueueService } from "../queue/queue.service";
import { TurnstileService } from "../turnstile/turnstile.service";

@Injectable()
export class LeadsService {
  private readonly logger = new Logger(LeadsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly turnstile: TurnstileService,
    private readonly config: ConfigService,
  ) {}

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
    remoteIp?: string,
  ): Promise<CreateLeadResponseDto> {
    // Validação de Cloudflare Turnstile em produção (quando a secret key está configurada).
    const turnstileOk = await this.turnstile.validate(dto.turnstileToken, remoteIp);
    if (!turnstileOk) {
      throw new ForbiddenException("Turnstile validation failed");
    }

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

    // O cliente só conhece o ID público; a chave estrangeira usa o ID interno.
    const simulation = await this.prisma.simulation.findUnique({
      where: { publicId: dto.simulationId },
      select: { id: true },
    });
    if (!simulation) {
      throw new BadRequestException("Simulação não encontrada");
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
          simulationId: simulation.id,
          // Sem e-mail real, o link é mostrado na tela já com o pedido em preparação.
          ...(this.config.get<boolean>("proposalLinkOnScreen") && {
            downloadToken: randomUUID(),
            expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
          }),
        },
      });

      return { lead, proposal };
    });

    // Enfileira a entrega fora da transação (a fila não é transacional com o banco).
    // Se falhar, a proposta fica pendente e a varredura de recuperação reinsere.
    await this.queue.enqueueProposal(key, {
      proposalId: result.proposal.id,
      leadId: result.lead.id,
    });

    this.logger.log("Lead e proposta criados, job de entrega enfileirado", {
      proposalId: result.proposal.id,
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
      simulationId: dto.simulationId,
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
    proposal: { id: string; status: string; idempotencyKey: string; downloadToken: string | null },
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
        ...(this.config.get<boolean>("proposalLinkOnScreen") &&
          proposal.downloadToken && { accessToken: proposal.downloadToken }),
      },
    };
  }
}
