/** Gravação no PostgreSQL real, com um agente e valores fictícios. */

import { PrismaClient } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import { saveAneelTariffs, type AneelTariff } from "../src/aneel-importer";

const prisma = new PrismaClient();
const tariff = (from: string, te: string): AneelTariff => ({
  agent: "UHENPAL",
  subgroup: "B1",
  te,
  tusd: "0.500000",
  fioB: "0.200000",
  effectiveFrom: new Date(from),
  effectiveTo: new Date("2099-12-31"),
  resolution: "RESOLUÇÃO FICTÍCIA",
});

describe.runIf(process.env["DATABASE_URL"])("gravação das tarifas", () => {
  afterAll(async () => {
    await prisma.distributor.deleteMany({ where: { codeANEEL: "UHENPAL" } });
    await prisma.$disconnect();
  });

  it("é idempotente e encerra a vigência anterior", async () => {
    await saveAneelTariffs(prisma, [tariff("2090-01-01", "0.300000")]);
    await saveAneelTariffs(prisma, [tariff("2090-01-01", "0.310000")]);
    await saveAneelTariffs(prisma, [tariff("2091-01-01", "0.320000")]);

    const stored = await prisma.tariff.findMany({
      where: { distributor: { codeANEEL: "UHENPAL" } },
      orderBy: { effectiveFrom: "asc" },
    });
    expect(stored.map((t) => Number(t.te))).toEqual([0.31, 0.32]);
    expect(stored[0]!.effectiveTo!.getTime()).toBeLessThan(stored[1]!.effectiveFrom.getTime());
  });
});
