/**
 * End-to-end integration tests for simulations.
 * Uses Supertest with NestJS Test utility, real Express app,
 * real PostgreSQL and real PrismaClient.
 * Validates POST /v1/simulations (recalculate, save, return public ID),
 * GET /v1/simulations/{id} (reopen frozen public content), validation errors,
 * and that changing assumptions does not alter saved results.
 */

import type { INestApplication } from "@nestjs/common";
import { ValidationPipe } from "@nestjs/common";
import type { TestingModule } from "@nestjs/testing";
import { Test } from "@nestjs/testing";
import { AppModule } from "../app.module";
import { PrismaService } from "../prisma/prisma.service";
import { PinoLogger } from "../logger/pino-logger";
import { HttpExceptionFilter } from "../common/exceptions/http-exception.filter";
import request from "supertest";

describe("Simulations (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let simulationPublicId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useLogger(app.get(PinoLogger));
    app.enableCors();
    app.setGlobalPrefix("v1");

    prisma = app.get(PrismaService);
    await app.init();
  });

  afterAll(async () => {
    if (simulationPublicId) {
      await prisma.simulation.delete({ where: { publicId: simulationPublicId } });
    }
    await prisma?.$disconnect();
    await app.close();
  });

  describe("POST /v1/simulations", () => {
    it("should create a simulation and return public ID and result", async () => {
      const response = await request(app.getHttpServer())
        .post("/v1/simulations")
        .send({
          cep: "35500-000",
          latitude: -20.7587,
          longitude: -42.8666,
          connectionType: "monofasico",
          monthlyConsumption: 250,
          roof: { azimuth: 180, tilt: 25, availableArea: 50 },
          module: { wp: 500, area: 2.2 },
        })
        .expect(201);

      expect(response.body.publicId).toBeDefined();

      expect(response.body.publicId).toBeDefined();
      expect(response.body.publicId).toMatch(/^pub_/);
      expect(response.body.calculationVersion).toBeDefined();
      expect(response.body.installedKwp).toBeDefined();
      expect(response.body.modules).toBeGreaterThan(0);
      expect(response.body.monthlyGeneration).toHaveLength(12);
      expect(response.body.annualGeneration).toBeDefined();
      expect(response.body.totalInvestment).toBeDefined();
      expect(response.body.irradianceSource).toBeDefined();
      expect(response.body.irradianceVersion).toBeDefined();

      simulationPublicId = response.body.publicId;
    });

    it("should reject invalid connection type", async () => {
      await request(app.getHttpServer())
        .post("/v1/simulations")
        .send({
          connectionType: "invalid",
          monthlyConsumption: 250,
          roof: { azimuth: 180, tilt: 25 },
        })
        .expect(400);
    });

    it("should reject negative consumption", async () => {
      await request(app.getHttpServer())
        .post("/v1/simulations")
        .send({
          connectionType: "monofasico",
          monthlyConsumption: -100,
          roof: { azimuth: 180, tilt: 25 },
        })
        .expect(400);
    });
  });

  describe("Consumption and location", () => {
    const base = {
      latitude: -20.7587,
      longitude: -42.8666,
      connectionType: "monofasico",
      roof: { azimuth: 0, tilt: 20 },
    };
    const post = (body: object) =>
      request(app.getHttpServer()).post("/v1/simulations").send({ ...base, ...body });

    it("uses all twelve monthly values", async () => {
      const values = [100, 200, 300, 400, 500, 600, 100, 200, 300, 400, 500, 600];
      const response = await post({ monthlyConsumptionValues: values }).expect(201);
      expect(response.body.monthlyConsumption).toEqual(values);
      // (soma 4200) - 12 × 30 de disponibilidade
      expect(response.body.annualTargetConsumption).toBe("3840.00");
      expect(response.body.cashFlows).toHaveLength(26);
      expect(response.body.tariffSource).toContain("Demonstração");

      const reopened = await request(app.getHttpServer())
        .get(`/v1/simulations/${response.body.publicId}`)
        .expect(200);
      expect(reopened.body).toEqual(response.body);
    });

    it("recalculates with chosen assumptions and freezes them", async () => {
      const first = await post({ monthlyConsumption: 300 }).expect(201);
      const second = await post({
        monthlyConsumption: 300,
        assumptions: { costPerWp: 7 },
      }).expect(201);
      expect(second.body.publicId).not.toBe(first.body.publicId);
      expect(second.body.assumptions.costPerWp).toBe(7);
      expect(Number(second.body.totalInvestment)).toBeGreaterThan(
        Number(first.body.totalInvestment),
      );
      expect(second.body.calculationVersion).toMatch(/-custom$/);
      // Reenviar os valores atuais não marca o cenário como alterado.
      const same = await post({
        monthlyConsumption: 300,
        assumptions: first.body.assumptions,
      }).expect(201);
      expect(same.body.calculationVersion).toBe(first.body.calculationVersion);
      await post({ monthlyConsumption: 300, assumptions: { discountRate: 5 } }).expect(400);
    });

    it("rejects incomplete or negative monthly values", async () => {
      await post({ monthlyConsumptionValues: [100, 200] }).expect(400);
      await post({ monthlyConsumptionValues: [...Array(11).fill(100), -1] }).expect(400);
    });

    it("rejects a site without nearby irradiation data", async () => {
      await post({ latitude: -3.119, longitude: -60.0217, monthlyConsumption: 300 }).expect(400);
    });
  });

  describe("GET /v1/simulations/{id}", () => {
    it("should reopen the frozen simulation by public ID", async () => {
      expect(simulationPublicId).toBeDefined();

      const response = await request(app.getHttpServer())
        .get(`/v1/simulations/${simulationPublicId}`)
        .expect(200);

      expect(response.body.publicId).toBe(simulationPublicId);
      expect(response.body.calculationVersion).toBeDefined();
      expect(response.body.installedKwp).toBeDefined();
      expect(response.body.annualGeneration).toBeDefined();
      expect(response.body.totalInvestment).toBeDefined();
    });

    it("should return 404 for non-existent simulation", async () => {
      await request(app.getHttpServer())
        .get("/v1/simulations/pub_nonexistent00000000000000")
        .expect(404);
    });
  });
});
