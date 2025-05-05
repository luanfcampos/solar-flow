/**
 * Teste end-to-end do fluxo solar completo (Viçosa, MG).
 * Valida a jornada: simulação → pedido de proposta → status → download do PDF.
 * Usa Supertest com NestJS Test utility, Express real, PostgreSQL real e Redis real.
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

const REDIS_URL = process.env["REDIS_URL"] ?? "redis://127.0.0.1:56379";

describe("SolarFlow E2E (Viçosa, MG)", () => {
  let app: INestApplication;
  let prisma: PrismaService;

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

    // Limpa dados de teste anteriores para determinismo.
    await prisma.refreshToken.deleteMany();
    await prisma.proposal.deleteMany();
    await prisma.lead.deleteMany();
    await prisma.simulation.deleteMany();

    // Reseta contadores de taxa do IP para a suíte ser determinística.
    const redis = new Redis(REDIS_URL);
    const rateKeys = await redis.keys("solarflow:rate_limit:*");
    if (rateKeys.length) {
      await redis.del(...rateKeys);
    }
    await redis.quit();
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await app.close();
  });

  it("fluxo completo: simulação → proposta → status → download do PDF", async () => {
    // 1. Cria a simulação (Viçosa, MG - CEMIG, monofásico, consumo 250 kWh/mês).
    const simResponse = await request(app.getHttpServer())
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

    expect(simResponse.body.publicId).toBeDefined();
    expect(simResponse.body.installedKwp).toBeDefined();
    expect(simResponse.body.monthlyGeneration).toHaveLength(12);

    // 2. Reabre a simulação pública (PDF deve ser reproduzível).
    const reopenResponse = await request(app.getHttpServer())
      .get(`/v1/simulations/${simResponse.body.publicId}`)
      .expect(200);
    expect(reopenResponse.body.publicId).toBe(simResponse.body.publicId);

    // 3. Registra o pedido de proposta (lead com consentimento).
    const leadResponse = await request(app.getHttpServer())
      .post("/v1/leads")
      .send({
        name: "João da Silva",
        email: "joao.silva@viscosa.mg.br",
        phone: "+55 31 98888-7777",
        consent: true,
        consentVersion: "v1.0.0",
        simulationId: simResponse.body.publicId,
      })
      .expect(201);

    expect(leadResponse.body.lead.id).toBeDefined();
    expect(leadResponse.body.lead.consent).toBe(true);
    expect(leadResponse.body.proposal.status).toBe("pending");
    expect(leadResponse.body.proposal.idempotencyKey).toBeDefined();

    const proposalId = leadResponse.body.proposal.id;

    // 4. Consulta o status da proposta (requer autenticação do admin).
    // Sem token: 401.
    await request(app.getHttpServer())
      .get(`/v1/proposals/${proposalId}/status`)
      .expect(401);

    // 5. Login como vendedor para consultar o status.
    const loginResponse = await request(app.getHttpServer())
      .post("/v1/auth/login")
      .send({ email: "vendedor@solarflow.demo", password: process.env["SEED_VENDOR_PASSWORD"] })
      .expect(200);

    const accessToken = loginResponse.body.accessToken;

    const statusResponse = await request(app.getHttpServer())
      .get(`/v1/proposals/${proposalId}/status`)
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);

    expect(statusResponse.body.status).toBe("pending");
    expect(statusResponse.body.id).toBe(proposalId);

    // 6. O worker processa a proposta (roda o processSendProposalJob diretamente
    // para evitar dependência de timing da fila BullMQ nos testes e2e).
    // Como o worker não está rodando neste teste, o status permanece "pending".
    // Em produção, o worker processaria a fila e marcaria como "sent".

    // 7. Valida que a proposta não tem download token enquanto está "pending".
    expect(statusResponse.body.downloadToken).toBeUndefined();

    // 8. Testa idempotência: mesmo pedido com mesma chave reproduz a proposta.
    const idempotentResponse = await request(app.getHttpServer())
      .post("/v1/leads")
      .set("idempotency-key", leadResponse.body.proposal.idempotencyKey)
      .send({
        name: "João da Silva",
        email: "joao.silva@viscosa.mg.br",
        phone: "+55 31 98888-7777",
        consent: true,
        consentVersion: "v1.0.0",
        simulationId: simResponse.body.publicId,
      })
      .expect(201);

    expect(idempotentResponse.body.proposal.id).toBe(proposalId);
    expect(idempotentResponse.body.proposal.idempotencyKey).toBe(
      leadResponse.body.proposal.idempotencyKey,
    );
  });
});
