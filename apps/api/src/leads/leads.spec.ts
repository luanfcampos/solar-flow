/**
 * Testes de integração para o pedido de proposta (leads).
 * Usa Supertest com NestJS Test utility, Express real, PostgreSQL real e Redis
 * real. Valida POST /v1/leads: criação com consentimento, idempotência (mesma
 * chave + mesmo corpo reproduz; mesma chave + corpo diferente falha com 409),
 * duas submissões iguais, rejeição de consentimento ausente e rate limit por IP.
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
import Redis from "ioredis";

describe("Leads (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const createdLeadIds: string[] = [];

  const baseLead = {
    name: "Maria da Silva",
    email: "maria.silva@exemplo.com.br",
    phone: "+55 31 99999-0000",
    consent: true,
    consentVersion: "v1.0.0",
  };

  function track(response: { status: number; body: { lead?: { id: string } } }): void {
    if (response.status === 201 && response.body?.lead?.id) {
      createdLeadIds.push(response.body.lead.id);
    }
  }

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

    // Reseta contadores de taxa do IP para a suíte ser determinística entre
    // execuções (o Redis mantém os contadores com TTL de 60s).
    const redis = new Redis("redis://localhost:6379");
    const rateKeys = await redis.keys("solarflow:rate_limit:*");
    if (rateKeys.length) {
      await redis.del(...rateKeys);
    }
    await redis.quit();
  });

  afterAll(async () => {
    for (const leadId of createdLeadIds) {
      await prisma.lead.delete({ where: { id: leadId } }).catch(() => undefined);
    }
    await prisma?.$disconnect();
    await app.close();
  });

  describe("POST /v1/leads", () => {
    it("should create a lead with consent and a pending proposal", async () => {
      const response = await request(app.getHttpServer())
        .post("/v1/leads")
        .send(baseLead)
        .expect(201);

      track(response);
      expect(response.body.lead.id).toBeDefined();
      expect(response.body.lead.name).toBe(baseLead.name);
      expect(response.body.lead.email).toBe(baseLead.email);
      expect(response.body.lead.consent).toBe(true);
      expect(response.body.lead.consentVersion).toBe(baseLead.consentVersion);
      expect(response.body.proposal.id).toBeDefined();
      expect(response.body.proposal.status).toBe("pending");
      expect(response.body.proposal.idempotencyKey).toBeDefined();
    });

    it("should reject a request without explicit consent", async () => {
      await request(app.getHttpServer())
        .post("/v1/leads")
        .send({ ...baseLead, consent: false })
        .expect(400);
    });

    it("should reproduce the request when same idempotency key and same body", async () => {
      const key = "idem-lead-reproduce-001";
      const first = await request(app.getHttpServer())
        .post("/v1/leads")
        .set("idempotency-key", key)
        .send(baseLead)
        .expect(201);
      track(first);

      const second = await request(app.getHttpServer())
        .post("/v1/leads")
        .set("idempotency-key", key)
        .send(baseLead)
        .expect(201);

      expect(second.body.proposal.id).toBe(first.body.proposal.id);
      expect(second.body.proposal.idempotencyKey).toBe(key);
      expect(second.body.lead.email).toBe(first.body.lead.email);
    });

    it("should fail with 409 when same idempotency key and different body", async () => {
      const key = "idem-lead-different-body-002";
      const first = await request(app.getHttpServer())
        .post("/v1/leads")
        .set("idempotency-key", key)
        .send(baseLead)
        .expect(201);
      track(first);

      await request(app.getHttpServer())
        .post("/v1/leads")
        .set("idempotency-key", key)
        .send({ ...baseLead, name: "Outro Nome" })
        .expect(409);
    });
  });

  describe("Rate limit by IP", () => {
    it("should reject requests above the IP limit with 429", async () => {
      // Reseta contadores de taxa do IP para o teste ser determinístico.
      const redis = new Redis("redis://localhost:6379");
      const keys = await redis.keys("solarflow:rate_limit:*");
      if (keys.length) {
        await redis.del(...keys);
      }
      await redis.quit();

      let saw429 = false;
      for (let i = 0; i < 15; i++) {
        const response = await request(app.getHttpServer())
          .post("/v1/leads")
          .send({ ...baseLead, email: `rate-limit-${i}@exemplo.com.br` });
        track(response);
        if (response.status === 429) {
          saw429 = true;
        }
      }

      expect(saw429).toBe(true);
    });
  });
});
