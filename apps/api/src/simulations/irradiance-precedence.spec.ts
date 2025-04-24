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
  const ids = ["teste-demo", "teste-oficial"];
  let publicId: string | undefined;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.irradiancePoint.createMany({
      data: [
        { id: ids[0]!, latitude: -5, longitude: -60, source: "Teste - Demonstração", version: "t", ...months },
        { id: ids[1]!, latitude: -5.2, longitude: -60, source: "Teste oficial", version: "t", ...months },
      ],
    });
  });

  afterAll(async () => {
    if (publicId) await prisma.simulation.delete({ where: { publicId } });
    await prisma.irradiancePoint.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  it("prefere o dado oficial ao ponto de demonstração mais próximo", async () => {
    const res = await request(app.getHttpServer())
      .post("/simulations")
      .send({ latitude: -5, longitude: -60, connectionType: "monofasico", monthlyConsumption: 300, roof: { azimuth: 0, tilt: 10 } })
      .expect(201);
    publicId = res.body.publicId;
    expect(res.body.irradianceSource).toBe("Teste oficial");
  });
});
