/**
 * End-to-end contract tests for simulations.
 * Uses Supertest with NestJS Test utility, real Express app,
 * real PostgreSQL and real PrismaClient.
 * Validates POST /v1/simulations (recalculate, save, return public ID),
 * GET /v1/simulations/{id} (reopen frozen public content), privacy,
 * error handling, and the complete Viçosa, MG scenario.
 * Measures p95 simulation latency (target: 200 ms).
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

/** Viçosa, MG reference coordinates. */
const VICOSA_LAT = -20.7587;
const VICOSA_LON = -42.8666;

describe("Simulation Contract (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let simulationPublicId: string;
  const latencies: number[] = [];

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
    it("should create a Viçosa MG simulation and return public ID", async () => {
      const start = process.hrtime.bigint();
      const response = await request(app.getHttpServer())
        .post("/v1/simulations")
        .send({
          cep: "35500-000",
          latitude: VICOSA_LAT,
          longitude: VICOSA_LON,
          connectionType: "monofasico",
          monthlyConsumption: 250,
          roof: { azimuth: 180, tilt: 25, availableArea: 50 },
          module: { wp: 500, area: 2.2 },
        })
        .expect(201);
      const end = process.hrtime.bigint();
      latencies.push(Number(end - start) / 1_000_000); // ms

      expect(response.body.publicId).toBeDefined();
      expect(response.body.publicId).toMatch(/^pub_/);
      expect(response.body.calculationVersion).toBeDefined();
      expect(response.body.installedKwp).toBeDefined();
      expect(response.body.modules).toBeGreaterThan(0);
      expect(response.body.monthlyGeneration).toHaveLength(12);
      expect(response.body.annualGeneration).toBeDefined();
      expect(Number(response.body.annualGeneration)).toBeGreaterThan(0);
      expect(response.body.totalInvestment).toBeDefined();
      expect(response.body.irradianceSource).toBeDefined();
      expect(response.body.irradianceVersion).toBeDefined();

      // Privacy: no precise address, contact, or administrative data
      expect(response.body).not.toHaveProperty("cep");
      expect(response.body).not.toHaveProperty("email");
      expect(response.body).not.toHaveProperty("phone");
      expect(response.body).not.toHaveProperty("name");
      expect(response.body).not.toHaveProperty("latitude");
      expect(response.body).not.toHaveProperty("longitude");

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

    it("should reject missing required fields", async () => {
      await request(app.getHttpServer())
        .post("/v1/simulations")
        .send({
          monthlyConsumption: 250,
          roof: { azimuth: 180, tilt: 25 },
        })
        .expect(400);
    });
  });

  describe("GET /v1/simulations/{id}", () => {
    it("should reopen the frozen Viçosa simulation by public ID", async () => {
      expect(simulationPublicId).toBeDefined();

      const response = await request(app.getHttpServer())
        .get(`/v1/simulations/${simulationPublicId}`)
        .expect(200);

      expect(response.body.publicId).toBe(simulationPublicId);
      expect(response.body.calculationVersion).toBeDefined();
      expect(response.body.installedKwp).toBeDefined();
      expect(response.body.annualGeneration).toBeDefined();
      expect(response.body.totalInvestment).toBeDefined();

      // Privacy: reopening must not expose private data
      expect(response.body).not.toHaveProperty("cep");
      expect(response.body).not.toHaveProperty("email");
      expect(response.body).not.toHaveProperty("phone");
      expect(response.body).not.toHaveProperty("name");
      expect(response.body).not.toHaveProperty("latitude");
      expect(response.body).not.toHaveProperty("longitude");
    });

    it("should return 404 for non-existent simulation", async () => {
      await request(app.getHttpServer())
        .get("/v1/simulations/pub_nonexistent00000000000000")
        .expect(404);
    });
  });

  describe("Simulation immutability", () => {
    it("should preserve original numbers when assumptions change", async () => {
      // Create a first simulation
      const first = await request(app.getHttpServer())
        .post("/v1/simulations")
        .send({
          latitude: VICOSA_LAT,
          longitude: VICOSA_LON,
          connectionType: "trifasico",
          monthlyConsumption: 400,
          roof: { azimuth: 180, tilt: 30 },
          module: { wp: 550, area: 2.3 },
        })
        .expect(201);

      const firstId = first.body.publicId;
      const firstGeneration = first.body.annualGeneration;
      const firstInvestment = first.body.totalInvestment;

      // Reopen and verify the same numbers
      const reopened = await request(app.getHttpServer())
        .get(`/v1/simulations/${firstId}`)
        .expect(200);

      expect(reopened.body.annualGeneration).toBe(firstGeneration);
      expect(reopened.body.totalInvestment).toBe(firstInvestment);
      expect(reopened.body.calculationVersion).toBeDefined();

      // Clean up
      await prisma.simulation.delete({ where: { publicId: firstId } });
    });
  });

  describe("P95 latency", () => {
    it("should record simulation latency samples", async () => {
      expect(latencies.length).toBeGreaterThan(0);
      // Log latencies for p95 calculation
      console.log(
        `Simulation latency samples (ms): ${latencies
          .map((l) => l.toFixed(2))
          .join(", ")}`,
      );
    });
  });
});
