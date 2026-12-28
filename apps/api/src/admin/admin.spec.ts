import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { vi } from "vitest";
import { ValidationPipe } from "@nestjs/common";
/**
 * Falhas de fila e retenção de leads, com PostgreSQL e Redis reais.
 */

import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { join } from "path";
import request from "supertest";
import { AppModule } from "../app.module";
import { privateDir } from "../common/private-dir";
import { PrismaService } from "../prisma/prisma.service";
import { AdminService } from "./admin.service";

describe("Admin (e2e)", () => {
  let app: INestApplication;
  let token: string;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix("v1");
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();

    const login = await request(app.getHttpServer())
      .post("/v1/auth/login")
      .send({ email: "admin@solarflow.demo", password: process.env["SEED_ADMIN_PASSWORD"] })
      .expect(200);
    token = login.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it("lists failed jobs without stack traces", async () => {
    const response = await request(app.getHttpServer())
      .get("/v1/admin/jobs/failed")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    for (const job of response.body) expect(job).not.toHaveProperty("stack");
  });

  it("answers 404 when retrying a job that is not failed", async () => {
    await request(app.getHttpServer())
      .post("/v1/admin/jobs/inexistente/retry")
      .set("Authorization", `Bearer ${token}`)
      .expect(404);
  });

  const api = (method: "get" | "patch" | "put", url: string) =>
    request(app.getHttpServer())[method](`/v1/admin/${url}`).set("Authorization", `Bearer ${token}`);

  it("lists proposals, audits status changes and serves the PDF to staff", async () => {
    const prisma = app.get(PrismaService);
    const lead = await prisma.lead.create({
      data: {
        name: "Pessoa Fictícia",
        email: "painel@example.com",
        phone: "31900000000",
        consent: true,
        consentAt: new Date(),
        consentVersion: "1",
        retentionUntil: new Date("2099-01-01"),
        proposals: {
          create: { object: "teste", status: "sent", idempotencyKey: `staff-${Date.now()}` },
        },
      },
      include: { proposals: true },
    });
    const proposal = lead.proposals[0]!;
    mkdirSync(join(privateDir(), "proposals"), { recursive: true });
    writeFileSync(join(privateDir(), "proposals", `${proposal.id}.pdf`), "%PDF-ficticio");

    const list = await api("get", "leads?search=painel@example.com").expect(200);
    expect(list.body.items[0].proposals).toEqual([{ id: proposal.id, status: "sent", emailStatus: "pending" }]);
    await api("patch", `leads/${lead.id}/status`).send({ status: "contacted" }).expect(200);
    await api("get", `proposals/${proposal.id}/file`).expect("Content-Type", /pdf/).expect(200);
    expect((await prisma.proposal.findUnique({ where: { id: proposal.id } }))!.status).toBe("sent");
    await request(app.getHttpServer()).get(`/v1/admin/proposals/${proposal.id}/file`).expect(401);

    const events = await api("get", "audit").expect(200);
    const types = events.body.events
      .filter((e: { targetId: string }) => [lead.id, proposal.id].includes(e.targetId))
      .map((e: { type: string }) => e.type);
    expect(types.sort()).toEqual(["lead_status", "proposal_accessed"]);
    await prisma.lead.delete({ where: { id: lead.id } });
  });

  it("keeps the customer link working after the first download", async () => {
    const prisma = app.get(PrismaService);
    const token = `token-${Date.now()}`;
    const lead = await prisma.lead.create({
      data: {
        name: "Pessoa Fictícia",
        email: "download@example.com",
        phone: "31900000000",
        consent: true,
        consentAt: new Date(),
        consentVersion: "1",
        retentionUntil: new Date("2099-01-01"),
        proposals: {
          create: {
            object: "teste",
            status: "sent",
            idempotencyKey: token,
            downloadToken: token,
            expiresAt: new Date(Date.now() + 86_400_000),
          },
        },
      },
      include: { proposals: true },
    });
    const id = lead.proposals[0]!.id;
    writeFileSync(join(privateDir(), "proposals", `${id}.pdf`), "%PDF-ficticio");

    const url = `/v1/proposals/${id}/file?token=${token}`;
    await request(app.getHttpServer()).get(url).expect(200);
    await request(app.getHttpServer()).get(url).expect(200);

    // Hosts without a permanent disk lose the file: say so before the browser leaves the page
    rmSync(join(privateDir(), "proposals", `${id}.pdf`));
    for (const lost of [url, url.replace("/file", "/download")]) {
      const { body } = await request(app.getHttpServer()).get(lost).expect(404);
      expect(body.message).toMatch(/não está mais disponível/);
    }
    await prisma.lead.delete({ where: { id: lead.id } });
  });

  it("audits the signed URL issued to staff when S3 is configured", async () => {
    const prisma = app.get(PrismaService);
    const lead = await prisma.lead.create({
      data: {
        name: "Pessoa Fictícia",
        email: "s3@example.com",
        phone: "31900000000",
        consent: true,
        consentAt: new Date(),
        consentVersion: "1",
        retentionUntil: new Date("2099-01-01"),
        proposals: {
          create: { object: "teste", status: "sent", idempotencyKey: `s3-${Date.now()}` },
        },
      },
      include: { proposals: true },
    });
    const id = lead.proposals[0]!.id;
    vi.stubEnv("AWS_S3_BUCKET", "bucket-ficticio");
    vi.stubEnv("AWS_REGION", "sa-east-1");
    vi.stubEnv("AWS_ACCESS_KEY_ID", "chave-ficticia");
    vi.stubEnv("AWS_SECRET_ACCESS_KEY", "segredo-ficticio");
    try {
      const res = await api("get", `proposals/${id}/download`).expect(200);
      expect(res.body.url).toContain("bucket-ficticio");
    } finally {
      vi.unstubAllEnvs();
    }
    expect(await prisma.auditEvent.count({ where: { targetId: id } })).toBe(1);
    await prisma.lead.delete({ where: { id: lead.id } });
  });

  it("refuses the assumptions to a vendor", async () => {
    const login = await request(app.getHttpServer())
      .post("/v1/auth/login")
      .send({ email: "vendedor@solarflow.demo", password: process.env["SEED_VENDOR_PASSWORD"] })
      .expect(200);
    const auth = { Authorization: `Bearer ${login.body.accessToken}` };
    await request(app.getHttpServer()).get("/v1/admin/assumptions").set(auth).expect(403);
    await request(app.getHttpServer()).put("/v1/admin/assumptions").set(auth).send({}).expect(403);
  });

  it("lists a job that really failed and puts it back in the queue", async () => {
    const connection = new Redis(process.env["REDIS_URL"]!, { maxRetriesPerRequest: null });
    const queue = new Queue("proposals", { connection });
    const job = await queue.add("falha-de-teste", {}, { attempts: 1 });
    const worker = new Worker(
      "proposals",
      async () => {
        throw new Error("falha provocada para pessoa@example.com");
      },
      { connection },
    );
    try {
      await vi.waitFor(async () => expect(await job.getState()).toBe("failed"), { timeout: 10_000 });
      await worker.close();

      const login = await request(app.getHttpServer())
        .post("/v1/auth/login")
        .send({ email: "admin@solarflow.demo", password: process.env["SEED_ADMIN_PASSWORD"] })
        .expect(200);
      const auth = { Authorization: `Bearer ${login.body.accessToken}` };
      const list = await request(app.getHttpServer()).get("/v1/admin/jobs/failed").set(auth).expect(200);
      const failed = list.body.find((item: { id: string }) => item.id === job.id);
      expect(failed.errorMessage).toContain("[e-mail]");

      await request(app.getHttpServer()).post(`/v1/admin/jobs/${job.id}/retry`).set(auth).expect(201);
      expect(await job.getState()).toBe("waiting");
    } finally {
      await worker.close();
      await job.remove();
      await queue.close();
      await connection.quit();
    }
  });

  it("publishes two assumption versions on the same day", async () => {
    const prisma = app.get(PrismaService);
    const original = await prisma.assumption.findFirstOrThrow({ where: { active: true } });
    const first = await api("put", "assumptions").send({ costPerWp: 4, upfrontExtras: 0 }).expect(200);
    const second = await api("put", "assumptions").send({ costPerWp: 4.1 }).expect(200);
    expect(second.body.version).not.toBe(first.body.version);

    // Restaura a versão ativa usada pelos demais testes.
    await prisma.assumption.deleteMany({ where: { id: { in: [first.body.id, second.body.id] } } });
    await prisma.assumption.update({ where: { id: original.id }, data: { active: true } });
  });

  it("removes expired leads together with their files", async () => {
    const prisma = app.get(PrismaService);
    const email = "retencao@example.com";
    const lead = await prisma.lead.create({
      data: {
        name: "Pessoa Fictícia",
        email,
        phone: "31900000000",
        consent: true,
        consentAt: new Date("2024-01-01"),
        consentVersion: "1",
        retentionUntil: new Date("2024-12-31"),
        proposals: { create: { object: "teste", idempotencyKey: `retention-${Date.now()}` } },
      },
      include: { proposals: true },
    });
    const pdf = join(privateDir(), "proposals", `${lead.proposals[0]!.id}.pdf`);
    const outbox = join(privateDir(), "outbox", "outbox.log");
    mkdirSync(join(privateDir(), "proposals"), { recursive: true });
    mkdirSync(join(privateDir(), "outbox"), { recursive: true });
    writeFileSync(pdf, "pdf fictício");
    appendFileSync(
      outbox,
      `--- Demo email (no real delivery) ---\nTo: ${email}\n\n` +
        "--- Demo email (no real delivery) ---\nTo: outra@example.com\n\n",
    );

    await app.get(AdminService).enforceLeadRetention();

    expect(await prisma.lead.findUnique({ where: { id: lead.id } })).toBeNull();
    expect(existsSync(pdf)).toBe(false);
    expect(readFileSync(outbox, "utf8")).not.toContain(email);
    expect(readFileSync(outbox, "utf8")).toContain("outra@example.com");
  });
});
