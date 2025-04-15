import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { afterAll, describe, expect, it } from "vitest";
import { scheduleTariffSync, TARIFF_QUEUE } from "./tariff-sync.js";

describe.runIf(process.env["REDIS_URL"])("agendamento das tarifas", () => {
  const connection = new Redis(process.env["REDIS_URL"] ?? "", { maxRetriesPerRequest: null });
  const queue = new Queue(`${TARIFF_QUEUE}-teste`, { connection });

  afterAll(async () => {
    await queue.obliterate({ force: true });
    await queue.close();
    await connection.quit();
  });

  it("mantém um único agendamento semanal", async () => {
    await scheduleTariffSync(queue);
    await scheduleTariffSync(queue);

    const schedulers = await queue.getJobSchedulers();
    expect(schedulers).toHaveLength(1);
    expect(Number(schedulers[0]!.every)).toBe(7 * 24 * 60 * 60 * 1000);
  });
});
