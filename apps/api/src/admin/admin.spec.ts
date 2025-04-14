/**
 * Falhas de fila e retenção de leads, com PostgreSQL e Redis reais.
 */

import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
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
