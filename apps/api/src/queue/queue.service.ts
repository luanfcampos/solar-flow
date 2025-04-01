/**
 * Serviço de fila BullMQ.
 * Expõe a fila de propostas para enfileirar jobs de entrega com id estável
 * (a chave idempotente) e uma varredura de recuperação que reinsere propostas
 * pendentes que ficaram para trás entre o banco e a fila.
 */

import { Injectable, OnModuleDestroy, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Queue } from "bullmq";
import Redis from "ioredis";
import { PrismaService } from "../prisma/prisma.service";

export const PROPOSALS_QUEUE = "proposals";
export const SEND_PROPOSAL_JOB = "send-proposal";
export const TARIFF_SYNC_JOB = "sync-tariffs";

interface ProposalJobPayload {
  proposalId: string;
  leadId: string;
  recovery?: boolean;
}

/**
 * Opções padrão dos jobs de proposta: 6 tentativas totais (1 inicial +
 * até 5 novas) com backoff exponencial crescente. Falhas são mantidas
 * (removeOnFail = 0) para auditoria e reprocessamento.
 */
const PROPOSAL_JOB_OPTIONS = {
  removeOnFail: 0,
  removeOnComplete: 1000,
  attempts: 6,
  backoff: { type: "exponential", delay: 1000 },
};

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private readonly connection: Redis;
  readonly proposals: Queue;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const redisUrl =
      this.configService.get<string>("redisUrl") ?? "redis://localhost:6379";
    this.connection = new Redis(redisUrl);
    this.proposals = new Queue(PROPOSALS_QUEUE, {
      connection: this.connection,
    });
  }

  /**
   * Enfileira um job de entrega de proposta com id estável igual à chave
   * idempotente. Mesma chave não cria job duplicado (o BullMQ rejeita jobIds
   * repetidos na fila).
   *
   * @param idempotencyKey - Chave idempotente usada como jobId
   * @param payload - Dados do job (proposalId, leadId)
   */
  async enqueueProposal(
    idempotencyKey: string,
    payload: ProposalJobPayload,
  ): Promise<void> {
    await this.proposals.add(SEND_PROPOSAL_JOB, payload, {
      jobId: idempotencyKey,
      ...PROPOSAL_JOB_OPTIONS,
    });
    this.logger.log(`Job enfileirado ${SEND_PROPOSAL_JOB}`, { jobId: idempotencyKey });
  }

  /**
   * Varredura de recuperação entre banco e fila. Localiza propostas pendentes
   * criadas antes do limite que ainda não têm job na fila e as reinsere.
   * Usada para fechar a janela entre o commit no banco e o enfileiramento.
   *
   * @param olderThanMs - Idade mínima (ms) para considerar uma proposta parada
   * @returns Quantidade de jobs reenfileirados
   */
  async recoverPending(olderThanMs: number): Promise<number> {
    const cutoff = new Date(Date.now() - olderThanMs);
    const pending = await this.prisma.proposal.findMany({
      where: { status: "pending", createdAt: { lt: cutoff } },
      include: { lead: true },
    });

    let enqueued = 0;
    for (const proposal of pending) {
      try {
        await this.proposals.add(SEND_PROPOSAL_JOB, {
          proposalId: proposal.id,
          leadId: proposal.leadId,
          recovery: true,
        } as ProposalJobPayload, {
          jobId: proposal.idempotencyKey,
          ...PROPOSAL_JOB_OPTIONS,
        });
        enqueued++;
      } catch {
        // Job com esse id já existe na fila (reenfileiramento concorrente): ignora.
        this.logger.debug(`Job já existe na fila, ignorado`, {
          jobId: proposal.idempotencyKey,
        });
      }
    }
    return enqueued;
  }

  async onModuleDestroy(): Promise<void> {
    await this.proposals.close();
    await this.connection.quit();
  }
}
