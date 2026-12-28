/**
 * SolarFlow worker entry point.
 * Executável separado que consome a fila BullMQ de propostas: renderiza o PDF,
 * armazena-o de forma privada e marca a proposta como enviada.
 */

import * as Sentry from "@sentry/node";
import { PrismaClient } from "@prisma/client";
import { Redis } from "ioredis";
import { runProcessor } from "./processor.js";
import { scrubEvent } from "./sentry-scrub.js";
import { runTariffSync, scheduleTariffSync } from "./tariff-sync.js";

const redisUrl = process.env["REDIS_URL"] ?? "redis://localhost:6379";

if (process.env["SENTRY_DSN"]) {
  Sentry.init({
    dsn: process.env["SENTRY_DSN"],
    sendDefaultPii: false,
    beforeSend: (event) => scrubEvent(event),
  });
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  await prisma.$connect();

  // Exigência do BullMQ para conexões de worker, que usam comandos bloqueantes.
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
  await connection.ping();

  const worker = runProcessor(connection, prisma);
  // Hospedagens com pouca memória desligam a coleta e importam as tarifas à parte.
  const tariffs =
    process.env["TARIFF_SYNC"] === "off" ? undefined : runTariffSync(connection, prisma);
  if (tariffs) await scheduleTariffSync(tariffs.queue);
  for (const queueWorker of [worker, tariffs?.worker]) {
    queueWorker?.on("failed", (_job, err) => Sentry.captureException(err));
  }
  console.log("SolarFlow worker iniciado, processando a fila de propostas", {
    queue: "proposals",
  });

  const shutdown = async (): Promise<void> => {
    await worker.close();
    await tariffs?.worker.close();
    await tariffs?.queue.close();
    await connection.quit();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGTERM", () => {
    void shutdown();
  });

  process.on("SIGINT", () => {
    void shutdown();
  });
}

main().catch((err: unknown) => {
  console.error("Falha ao iniciar o worker:", err);
  process.exit(1);
});
