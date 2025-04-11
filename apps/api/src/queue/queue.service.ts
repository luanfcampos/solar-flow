/**
 * Serviço de fila BullMQ.
 * Expõe a fila de propostas para enfileirar jobs de entrega com id estável
 * (a chave idempotente) e uma varredura de recuperação que reinsere propostas
 * pendentes que ficaram para trás entre o banco e a fila.
 */

import { Injectable, OnModuleDestroy, OnModuleInit, Logger } from "@nestjs/common";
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
 * até 5 novas) com backoff exponencial crescente. Jobs falhos são mantidos
 * para auditoria e reprocessamento.
 */
const PROPOSAL_JOB_OPTIONS = {
  removeOnFail: false,
  removeOnComplete: 1000,
  attempts: 6,
  backoff: { type: "exponential", delay: 1000 },
};

@Injectable()
export class QueueService implements OnModuleDestroy, OnModuleInit {
  private readonly logger = new Logger(QueueService.name);
  private readonly connection: Redis;
  readonly proposals: Queue;

  /**
   * Intervalo de repetição do sync semanal de tarifas: 7 dias em ms.
   * Mantido como constante para facilitar testes e ajustes futuros.
   */
  private readonly TARIFF_SYNC_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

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
   * Agenda a sincronização semanal de tarifas como um job recorrente do
   * BullMQ. Executa a cada 7 dias, independentemente de instâncias da API.
   * O job é idempotente: mesmo nome e dados não duplicam a repetição.
   */
  async scheduleTariffSync(): Promise<void> {
    await this.proposals.add(
      TARIFF_SYNC_JOB,
      { source: "ANEEL", triggeredBy: "weekly-sync" },
      {
        repeat: {
          every: this.TARIFF_SYNC_INTERVAL_MS,
        },
        removeOnFail: 0,
        removeOnComplete: 0,
      },
    );
    this.logger.log("Sync semanal de tarifas agendado", {
      job: TARIFF_SYNC_JOB,
      intervalMs: this.TARIFF_SYNC_INTERVAL_MS,
    });
  }

  async onModuleInit(): Promise<void> {
    await this.scheduleTariffSync();
    // Fecha a janela entre o commit no banco e o enfileiramento: reinsere
    // propostas pendentes que ficaram para trás (recuperação banco-fila).
    try {
      const enqueued = await this.recoverPending(60 * 60 * 1000); // 1 hora
      this.logger.log("Recuperação banco-fila concluída", { enqueued });
    } catch (err) {
      this.logger.warn("Recuperação banco-fila falhou", {
        message: err instanceof Error ? err.message : String(err),
      });
    }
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

  /**
   * Lista jobs falhados da fila de propostas, sanitizados (sem dados pessoais).
   * Usado pelo painel administrativo para inspeção e reprocessamento.
   *
   * @returns Array de jobs falhados com id, nome, data, erro sanitizado e attempts
   */
  async getFailedJobs(): Promise<Array<{
    id: string;
    name: string;
    failedAt: Date | null;
    attempts: number;
    errorMessage?: string;
  }>> {
    const failed = await this.proposals.getFailed();
    return failed.map((job) => ({
      id: job.id ?? "",
      name: job.name,
      failedAt: job.finishedOn ? new Date(job.finishedOn) : null,
      attempts: job.attemptsMade,
      // Sem stack; endereços de e-mail são ocultados.
      errorMessage: job.failedReason
        ?.replace(/[^\s@<>]+@[^\s@<>]+/g, "[e-mail]")
        .slice(0, 500),
    }));
  }

  /**
   * Reprocessa um job falhado. Move o job de volta para waiting para ser
   * processado novamente. Somente jobs em estado failed podem ser reenfileirados.
   *
   * @param jobId - ID do job falhado
   * @returns true se o job foi reenfileirado com sucesso
   */
  async retryFailedJob(jobId: string): Promise<boolean> {
    const job = await this.proposals.getJob(jobId);
    if (!job) {
      return false;
    }
    const state = await job.getState();
    if (state !== "failed") {
      return false;
    }
    await job.retry();
    return true;
  }
}
