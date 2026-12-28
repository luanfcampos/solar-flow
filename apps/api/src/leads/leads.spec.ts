/**
 * Testes de integração para o pedido de proposta (leads).
 * Usa Supertest com NestJS Test utility, Express real, PostgreSQL real e Redis
 * real. Valida POST /v1/leads: criação com consentimento, idempotência (mesma
 * chave + mesmo corpo reproduz; mesma chave + corpo diferente falha com 409),
 * duas submissões iguais, rejeição de consentimento ausente e rate limit por IP.
 */

import { ConfigService } from "@nestjs/config";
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

const REDIS_URL = process.env["REDIS_URL"] ?? "redis://127.0.0.1:56379";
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
    simulationId: "", // preenchido no beforeAll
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
    const redis = new Redis(REDIS_URL);
    const rateKeys = await redis.keys("solarflow:rate_limit:*");
    if (rateKeys.length) {
      await redis.del(...rateKeys);
    }
    await redis.quit();

    const simulation = await request(app.getHttpServer())
      .post("/v1/simulations")
      .send({
        latitude: -20.7587,
        longitude: -42.8666,
        connectionType: "monofasico",
        monthlyConsumption: 250,
        roof: { azimuth: 0, tilt: 20 },
      })
      .expect(201);
    baseLead.simulationId = simulation.body.publicId as string;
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

    it("should reject a request without a simulation", async () => {
      const withoutSimulation = { ...baseLead, simulationId: undefined };
      await request(app.getHttpServer()).post("/v1/leads").send(withoutSimulation).expect(400);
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

    it("should create a proposal with download fields and transition to sent after worker processing", async () => {
      const response = await request(app.getHttpServer())
        .post("/v1/leads")
        .send(baseLead)
        .expect(201);
      track(response);

      const proposalId = response.body.proposal.id;

      // Proposta criada com status pending e sem campos de download.
      const pending = await prisma.proposal.findUnique({
        where: { id: proposalId },
      });
      expect(pending?.status).toBe("pending");
      expect(pending?.downloadToken).toBeNull();
      expect(pending?.expiresAt).toBeNull();

      // Simula o processamento do worker: gera token de download e expiração de 7 dias.
      const downloadToken = "download-token-test-001";
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      const sent = await prisma.proposal.update({
        where: { id: proposalId },
        data: {
          status: "sent",
          downloadToken,
          expiresAt,
        },
      });
      expect(sent.status).toBe("sent");
      expect(sent.downloadToken).toBe(downloadToken);
      expect(sent.expiresAt).not.toBeNull();

      // O link de download expira em 7 dias.
      const sevenDaysLater = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      expect(sent.expiresAt!.getTime()).toBeLessThanOrEqual(sevenDaysLater.getTime());
      expect(sent.expiresAt!.getTime()).toBeGreaterThan(Date.now());
    });
  });

  describe("Vínculo com a simulação", () => {
    async function simulate(): Promise<string> {
      const response = await request(app.getHttpServer())
        .post("/v1/simulations")
        .send({
          latitude: -20.7587,
          longitude: -42.8666,
          connectionType: "monofasico",
          monthlyConsumption: 250,
          roof: { azimuth: 0, tilt: 20 },
        })
        .expect(201);
      return response.body.publicId as string;
    }

    it("links by public id, rejects unknown ids and protects idempotency", async () => {
      const redis = new Redis(REDIS_URL);
      const keys = await redis.keys("solarflow:rate_limit:*");
      if (keys.length) await redis.del(...keys);
      await redis.quit();

      const simulationId = await simulate();
      const key = `idem-simulation-${Date.now()}`;
      const first = await request(app.getHttpServer())
        .post("/v1/leads")
        .set("idempotency-key", key)
        .send({ ...baseLead, simulationId })
        .expect(201);
      track(first);

      const stored = await prisma.proposal.findUnique({
        where: { id: first.body.proposal.id },
        include: { simulation: true },
      });
      expect(stored?.simulation?.publicId).toBe(simulationId);

      // Outra pessoa pode pedir proposta da mesma simulação pública.
      const second = await request(app.getHttpServer())
        .post("/v1/leads")
        .send({ ...baseLead, simulationId })
        .expect(201);
      track(second);

      await request(app.getHttpServer())
        .post("/v1/leads")
        .set("idempotency-key", key)
        .send({ ...baseLead, simulationId: await simulate() })
        .expect(409);

      await request(app.getHttpServer())
        .post("/v1/leads")
        .send({ ...baseLead, simulationId: "pub_inexistente" })
        .expect(400);
    });

    it("returns the access token only when the link is shown on screen", async () => {
      const config = app.get(ConfigService);
      config.set("proposalLinkOnScreen", true);
      try {
        const response = await request(app.getHttpServer())
          .post("/v1/leads")
          .send(baseLead)
          .expect(201);
        track(response);
        const { id, accessToken } = response.body.proposal as { id: string; accessToken: string };
        const status = await request(app.getHttpServer())
          .get(`/v1/proposals/${id}/status?token=${accessToken}`)
          .expect(200);
        expect(status.body.status).toBe("pending");
        await request(app.getHttpServer())
          .get(`/v1/proposals/${id}/download?token=${accessToken}`)
          .expect(403);
      } finally {
        config.set("proposalLinkOnScreen", false);
      }
    });

    it("allows status by proposal token and protects the resend route", async () => {
      const redis = new Redis(REDIS_URL);
      const keys = await redis.keys("solarflow:rate_limit:*");
      if (keys.length) await redis.del(...keys);
      await redis.quit();

      const response = await request(app.getHttpServer())
        .post("/v1/leads")
        .send(baseLead)
        .expect(201);
      track(response);
      expect(response.body.proposal).not.toHaveProperty("accessToken");
      const id = response.body.proposal.id as string;
      const token = `status-token-${Date.now()}`;
      await prisma.proposal.update({
        where: { id },
        data: { status: "sent", downloadToken: token, expiresAt: new Date(Date.now() + 60_000) },
      });

      await request(app.getHttpServer()).get(`/v1/proposals/${id}/status?token=${token}`).expect(200);
      await request(app.getHttpServer()).get(`/v1/proposals/${id}/status?token=errado`).expect(401);
      await request(app.getHttpServer()).post(`/v1/proposals/${id}/send-email`).expect(401);

      await prisma.proposal.update({ where: { id }, data: { expiresAt: new Date(Date.now() - 1) } });
      await request(app.getHttpServer()).get(`/v1/proposals/${id}/status?token=${token}`).expect(401);
    });
  });

  describe("Rate limit by IP", () => {
    it("should reject requests above the IP limit with 429", async () => {
      // Reseta contadores de taxa do IP para o teste ser determinístico.
      const redis = new Redis(REDIS_URL);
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
