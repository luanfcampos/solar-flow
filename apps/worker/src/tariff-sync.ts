/**
 * Sincronização semanal das tarifas da ANEEL, em fila própria. Se a coleta
 * falhar, os últimos dados válidos permanecem e o job é repetido.
 */

import { Queue, Worker } from "bullmq";
import type { Redis } from "ioredis";
import type { PrismaClient } from "@prisma/client";
import { syncAneelTariffs } from "@solar-flow/database";

export const TARIFF_QUEUE = "tariff-sync";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Registra o agendamento; repetir o registro não o duplica. */
export async function scheduleTariffSync(queue: Queue): Promise<void> {
  await queue.upsertJobScheduler(
    "weekly",
    { every: WEEK_MS },
    {
      name: "sync-tariffs",
      opts: {
        attempts: 6,
        backoff: { type: "exponential", delay: 60_000 },
        removeOnComplete: 10,
        removeOnFail: 50,
      },
    },
  );
}

export function runTariffSync(
  connection: Redis,
  prisma: PrismaClient,
  sync: typeof syncAneelTariffs = syncAneelTariffs,
): { worker: Worker; queue: Queue } {
  const queue = new Queue(TARIFF_QUEUE, { connection });
  const worker = new Worker(
    TARIFF_QUEUE,
    async () => {
      const result = await sync(prisma);
      console.log("Tarifas sincronizadas", result);
      return result;
    },
    { connection },
  );
  return { worker, queue };
}
