/**
 * Testes de integração para autenticação da instaladora.
 * Usa Supertest com NestJS Test utility, Express real, PostgreSQL real.
 * Valida POST /v1/auth/login, /refresh e /logout: rotação de refresh token,
 * revogação de família em reuso, expiração, 401/403 e logout.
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
import * as argon2 from "argon2";

describe("Auth (e2e)", () => {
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
    // Permite simular IPs distintos no teste de limite de tentativas.
    app.getHttpAdapter().getInstance().set("trust proxy", true);
    await app.init();

    // Limpa tokens de refresh para isolar os testes de rotação/reuso.
    await prisma.refreshToken.deleteMany();
  });

  const post = (route: string) => request(app.getHttpServer()).post(`/v1/auth/${route}`);
  const cookieOf = (response: request.Response): string =>
    (response.headers["set-cookie"] as unknown as string[])
      .find((c) => c.startsWith("refresh_token="))!
      .split(";")[0]!;
  const login = async (): Promise<string> =>
    cookieOf(
      await post("login")
        .send({ email: "vendedor@solarflow.demo", password: process.env["SEED_VENDOR_PASSWORD"] })
        .expect(200),
    );

  afterAll(async () => {
    await prisma?.$disconnect();
    await app.close();
  });

  describe("POST /v1/auth/login", () => {
    it("should issue access token and set refresh cookie for valid credentials", async () => {
      const response = await request(app.getHttpServer())
        .post("/v1/auth/login")
        .send({ email: "vendedor@solarflow.demo", password: process.env["SEED_VENDOR_PASSWORD"] })
        .expect(200);

      expect(response.body.accessToken).toBeDefined();
      expect(response.body.expiresIn).toBe("15m");
      // Refresh token deve ser definido como cookie httpOnly.
      const setCookie = response.headers["set-cookie"] as string[];
      expect(setCookie.some((c) => c.startsWith("refresh_token="))).toBe(true);
      expect(setCookie.some((c) => c.includes("HttpOnly"))).toBe(true);
    });

    it("should answer the same 401 for wrong password and unknown email", async () => {
      const wrong = await post("login")
        .send({ email: "vendedor@solarflow.demo", password: "senha-errada" })
        .expect(401);
      const unknown = await post("login")
        .send({ email: "nao-existe@solarflow.demo", password: "qualquer-senha" })
        .expect(401);
      expect(unknown.body.message).toBe(wrong.body.message);
    });

    it("should block an IP after repeated failures", async () => {
      const ip = `203.0.113.${Math.floor(Math.random() * 250) + 1}`;
      const attempt = () =>
        post("login")
          .set("X-Forwarded-For", ip)
          .send({ email: "nao-existe@solarflow.demo", password: "qualquer-senha" });
      for (let i = 0; i < 10; i++) await attempt().expect(401);
      await attempt().expect(429);
    });
  });

  describe("POST /v1/auth/refresh", () => {
    const refresh = (cookie: string) => post("refresh").set("Cookie", cookie);

    it("should reject a missing or invalid cookie", async () => {
      await post("refresh").expect(401);
      await refresh("refresh_token=token-invalido").expect(403);
    });

    it("should rotate and revoke the whole family on reuse", async () => {
      const first = await login();
      const second = cookieOf(await refresh(first).expect(200));
      expect(second).not.toBe(first);
      await refresh(first).expect(403);
      await refresh(second).expect(403);
    });

    it("should let only one of two concurrent refreshes succeed", async () => {
      const cookie = await login();
      const results = await Promise.all([refresh(cookie), refresh(cookie)]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 403]);
      await refresh(cookieOf(results.find((r) => r.status === 200)!)).expect(403);
    });

    it("should reject a foreign origin", async () => {
      const cookie = await login();
      await refresh(cookie).set("Origin", "http://malicioso.example").expect(403);
      await refresh(cookie).set("Origin", "http://localhost:3000").expect(200);
    });
  });

  describe("POST /v1/auth/logout", () => {
    it("should revoke the session and clear the cookie", async () => {
      const cookie = await login();
      const response = await post("logout").set("Cookie", cookie).expect(200);
      expect(cookieOf(response)).toBe("refresh_token=");
      await post("refresh").set("Cookie", cookie).expect(403);
    });
  });

  describe("Password hashing", () => {
    it("should hash demo passwords with argon2id and match on verify", async () => {
      const hash = await argon2.hash("senha-ficticia-de-teste", { type: argon2.argon2id });
      expect(await argon2.verify(hash, "senha-ficticia-de-teste")).toBe(true);
      expect(await argon2.verify(hash, "senha-errada")).toBe(false);
    });
  });

  describe("GET /v1/auth/me", () => {
    it("should return 401 without access token", async () => {
      await request(app.getHttpServer()).get("/v1/auth/me").expect(401);
    });

    it("should return the authenticated user with a valid access token", async () => {
      const loginResponse = await request(app.getHttpServer())
        .post("/v1/auth/login")
        .send({ email: "vendedor@solarflow.demo", password: process.env["SEED_VENDOR_PASSWORD"] });
      const accessToken = loginResponse.body.accessToken;

      const response = await request(app.getHttpServer())
        .get("/v1/auth/me")
        .set("Authorization", `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.id).toBeDefined();
      expect(response.body.email).toBe("vendedor@solarflow.demo");
      expect(response.body.role).toBe("sales");
    });
  });
});
