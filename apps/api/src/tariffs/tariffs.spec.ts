/**
 * End-to-end integration tests for distributors and tariffs.
 * Uses Supertest with NestJS Test utility, real Express app,
 * real PostgreSQL and real PrismaClient.
 * Validates distributor listing by UF, tariff resolution by validity,
 * year transition, units, gaps and overlapping date conflicts.
 */

import type { INestApplication } from "@nestjs/common";
import { ValidationPipe } from "@nestjs/common";
import type { TestingModule } from "@nestjs/testing";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../app.module";
import { HttpExceptionFilter } from "../common/exceptions/http-exception.filter";
import { PrismaService } from "../prisma/prisma.service";

const TEST_CODE = "TEST-DIST";

describe("Distributors and Tariffs (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let distributorId: string;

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
    app.setGlobalPrefix("v1");
    await app.init();

    prisma = app.get(PrismaService);

    // Remove leftovers from an interrupted run (tariffs cascade)
    await prisma.distributor.deleteMany({ where: { codeANEEL: TEST_CODE } });
    const distributor = await prisma.distributor.create({
      data: { codeANEEL: TEST_CODE, name: "Test Distributor", uf: "SP" },
    });
    distributorId = distributor.id;
  });

  afterAll(async () => {
    // Filter by the unique code: an undefined id would match every row
    await prisma?.distributor.deleteMany({ where: { codeANEEL: TEST_CODE } });
    await app?.close();
  });

  describe("GET /v1/distributors", () => {
    it("should list all distributors", async () => {
      const response = await request(app.getHttpServer())
        .get("/v1/distributors")
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThan(0);
      for (const d of response.body) {
        expect(d).toHaveProperty("id");
        expect(d).toHaveProperty("codeANEEL");
        expect(d).toHaveProperty("name");
        expect(d).toHaveProperty("uf");
        expect(d).not.toHaveProperty("createdAt");
        expect(d).not.toHaveProperty("updatedAt");
      }
    });

    it("should filter distributors by UF", async () => {
      const response = await request(app.getHttpServer())
        .get("/v1/distributors?uf=MG")
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      for (const d of response.body) {
        expect(d.uf).toBe("MG");
      }
    });

    it("should return empty array for UF with no distributors", async () => {
      const response = await request(app.getHttpServer())
        .get("/v1/distributors?uf=ZZ")
        .expect(200);

      expect(response.body).toEqual([]);
    });

    it("should reject invalid UF format", async () => {
      await request(app.getHttpServer())
        .get("/v1/distributors?uf=brasil")
        .expect(400);
    });
  });

  describe("GET /v1/tariffs/current", () => {
    it("should return 404 when no tariff exists for distributor", async () => {
      await request(app.getHttpServer())
        .get(`/v1/tariffs/current?distributorId=${distributorId}`)
        .expect(404);
    });

    it("should resolve a single tariff in force for a date", async () => {
      await prisma.tariff.create({
        data: {
          distributorId,
          subgroup: "B1",
          modality: "convencional",
          te: 0.5,
          tusd: 0.3,
          fioB: 0.1,
          effectiveFrom: new Date("2025-01-01T00:00:00Z"),
          effectiveTo: null,
        },
      });

      const response = await request(app.getHttpServer())
        .get(
          `/v1/tariffs/current?distributorId=${distributorId}&subgroup=B1&modality=convencional&effectiveDate=2025-06-15T00:00:00Z`,
        )
        .expect(200);

      expect(response.body.te).toBe("0.500000");
      expect(response.body.tusd).toBe("0.300000");
      expect(response.body.fioB).toBe("0.100000");
      expect(response.body.subgroup).toBe("B1");
      expect(response.body.modality).toBe("convencional");
      expect(response.body.effectiveTo).toBe(null);
    });

    it("should resolve year transition: tariff effective before and after year boundary", async () => {
      await prisma.tariff.create({
        data: {
          distributorId,
          subgroup: "B2",
          modality: "convencional",
          te: 0.45,
          tusd: 0.25,
          fioB: 0.08,
          effectiveFrom: new Date("2024-01-01T00:00:00Z"),
          effectiveTo: new Date("2024-12-31T23:59:59Z"),
        },
      });
      await prisma.tariff.create({
        data: {
          distributorId,
          subgroup: "B2",
          modality: "convencional",
          te: 0.50,
          tusd: 0.30,
          fioB: 0.10,
          effectiveFrom: new Date("2025-01-01T00:00:00Z"),
          effectiveTo: null,
        },
      });

      const oldResponse = await request(app.getHttpServer())
        .get(
          `/v1/tariffs/current?distributorId=${distributorId}&subgroup=B2&modality=convencional&effectiveDate=2024-06-15T00:00:00Z`,
        )
        .expect(200);
      expect(oldResponse.body.te).toBe("0.450000");

      const newResponse = await request(app.getHttpServer())
        .get(
          `/v1/tariffs/current?distributorId=${distributorId}&subgroup=B2&modality=convencional&effectiveDate=2025-06-15T00:00:00Z`,
        )
        .expect(200);
      expect(newResponse.body.te).toBe("0.500000");
    });

    it("should detect gap: no tariff covers a date between ranges", async () => {
      const base = {
        distributorId,
        subgroup: "B3",
        modality: "convencional",
        te: 0.5,
        tusd: 0.3,
        fioB: 0.1,
      };
      await prisma.tariff.createMany({
        data: [
          {
            ...base,
            effectiveFrom: new Date("2024-01-01T00:00:00Z"),
            effectiveTo: new Date("2024-06-30T23:59:59Z"),
          },
          { ...base, effectiveFrom: new Date("2025-01-01T00:00:00Z") },
        ],
      });

      const response = await request(app.getHttpServer())
        .get(
          `/v1/tariffs/current?distributorId=${distributorId}&subgroup=B3&modality=convencional&effectiveDate=2024-09-15T00:00:00Z`,
        )
        .expect(404);
      expect(response.body.message).toContain("No tariff in force");
    });

    it("should detect overlapping ranges (ambiguity) and return 409", async () => {
      await prisma.tariff.create({
        data: {
          distributorId,
          subgroup: "B4",
          modality: "convencional",
          te: 0.55,
          tusd: 0.35,
          fioB: 0.12,
          effectiveFrom: new Date("2025-01-01T00:00:00Z"),
          effectiveTo: new Date("2025-12-31T23:59:59Z"),
        },
      });
      await prisma.tariff.create({
        data: {
          distributorId,
          subgroup: "B4",
          modality: "convencional",
          te: 0.60,
          tusd: 0.40,
          fioB: 0.15,
          effectiveFrom: new Date("2025-06-01T00:00:00Z"),
          effectiveTo: null,
        },
      });

      await request(app.getHttpServer())
        .get(
          `/v1/tariffs/current?distributorId=${distributorId}&subgroup=B4&modality=convencional&effectiveDate=2025-08-15T00:00:00Z`,
        )
        .expect(409);
    });

    it("should require distributorId", async () => {
      await request(app.getHttpServer())
        .get("/v1/tariffs/current")
        .expect(400);
    });
  });
});
