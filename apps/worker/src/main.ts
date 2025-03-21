/**
 * SolarFlow worker entry point.
 * Executável separado que consome a fila BullMQ de propostas.
 * Estabelece conexão com Redis e Prisma e deixa a fila pronta para processar jobs.
 */

import { PrismaClient } from "@prisma/client";
import { Queue } from "bullmq";
import { Redis } from "ioredis";

const redisUrl = process.env["REDIS_URL"] ?? "redis://localhost:6379";
const QUEUE_NAME = "proposals";

async function shutdown(
  prisma: PrismaClient,
  connection: Redis,
  proposalsQueue: Queue,
): Promise<void> {
  await proposalsQueue.close();
  await connection.quit();
  await prisma.$disconnect();
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  await prisma.$connect();

  const connection = new Redis(redisUrl);
  await connection.ping();

  const proposalsQueue = new Queue(QUEUE_NAME, { connection });
  await proposalsQueue.waitUntilReady();

  console.log("SolarFlow worker iniciado, fila de propostas pronta", {
    queue: QUEUE_NAME,
  });

  process.on("SIGTERM", () => {
    void shutdown(prisma, connection, proposalsQueue).then(() =>
      process.exit(0),
    );
  });

  process.on("SIGINT", () => {
    void shutdown(prisma, connection, proposalsQueue).then(() =>
      process.exit(0),
    );
  });
}

main().catch((err: unknown) => {
  console.error("Falha ao iniciar o worker:", err);
  process.exit(1);
});
