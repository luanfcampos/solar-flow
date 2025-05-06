/** Pontos fictícios em uma região sem outros dados. */

import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../app.module";
import { PrismaService } from "../prisma/prisma.service";

const months = Object.fromEntries(
  ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].map((m) => [m, 5]),
) as Record<"jan" | "feb" | "mar" | "apr" | "may" | "jun" | "jul" | "aug" | "sep" | "oct" | "nov" | "dec", number>;

describe("precedência da irradiação", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const ids = ["teste-demo", "teste-oficial", "teste-distante"];
  const publicIds: string[] = [];
  const simulate = (latitude: number) =>
    request(app.getHttpServer())
      .post("/simulations")
      .send({ latitude, longitude: -60, connectionType: "monofasico", monthlyConsumption: 300, roof: { azimuth: 0, tilt: 10 } });

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.irradiancePoint.createMany({
      data: [
        { id: ids[0]!, latitude: -5, longitude: -60, source: "Teste - Demonstração", version: "t", ...months },
        { id: ids[1]!, latitude: -5.2, longitude: -60, source: "Teste oficial", version: "t", ...months },
        { id: ids[2]!, latitude: -5.3, longitude: -60, source: "Teste oficial distante", version: "t", ...months },
      ],
    });
  });

  afterAll(async () => {
    await prisma.simulation.deleteMany({ where: { publicId: { in: publicIds } } });
    await prisma.irradiancePoint.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  it("prefere o dado oficial ao ponto de demonstração mais próximo", async () => {
    const res = await simulate(-5).expect(201);
    publicIds.push(res.body.publicId);
    expect(res.body.irradianceSource).toBe("Teste oficial");
    expect(res.body.irradianceDistanceKm).toBeCloseTo(22.24, 2);
  });

  it("recusa o ponto que está a mais de 50 km, mesmo dentro da faixa consultada", async () => {
    // 0,55° ao sul do último ponto: cerca de 61 km
    await simulate(-5.85).expect(400);
  });
});
