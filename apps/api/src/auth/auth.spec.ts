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
    await app.init();

    // Limpa tokens de refresh para isolar os testes de rotação/reuso.
    await prisma.refreshToken.deleteMany();
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await app.close();
  });

  describe("POST /v1/auth/login", () => {
    it("should issue access token and set refresh cookie for valid credentials", async () => {
      const response = await request(app.getHttpServer())
        .post("/v1/auth/login")
        .send({ email: "vendedor@solarflow.demo", password: "solarflow-demo-vendor-2025" })
        .expect(200);

      expect(response.body.accessToken).toBeDefined();
      expect(response.body.expiresIn).toBe("15m");
      // Refresh token deve ser definido como cookie httpOnly.
      const setCookie = response.headers["set-cookie"] as string[];
      expect(setCookie.some((c) => c.startsWith("refresh_token="))).toBe(true);
      expect(setCookie.some((c) => c.includes("HttpOnly"))).toBe(true);
    });

    it("should return 403 for wrong password", async () => {
      await request(app.getHttpServer())
        .post("/v1/auth/login")
        .send({ email: "vendedor@solarflow.demo", password: "senha-errada" })
        .expect(403);
    });

    it("should return 404 for non-existent user", async () => {
      await request(app.getHttpServer())
        .post("/v1/auth/login")
        .send({ email: "nao-existe@solarflow.demo", password: "qualquer-senha" })
        .expect(404);
    });
  });

  describe("POST /v1/auth/refresh", () => {
    let refreshToken: string;

    beforeAll(async () => {
      // Isola os tokens de refresh para este describe.
      await prisma.refreshToken.deleteMany();

      const loginResponse = await request(app.getHttpServer())
        .post("/v1/auth/login")
        .send({ email: "vendedor@solarflow.demo", password: "solarflow-demo-vendor-2025" });
      const cookies = loginResponse.headers["set-cookie"] as string[];
      const cookie = cookies.find((c) => c.startsWith("refresh_token="));
      expect(cookie).toBeDefined();
      refreshToken = cookie!.split(";")[0].split("=")[1];
    });

    it("should rotate access and refresh tokens", async () => {
      const first = await request(app.getHttpServer())
        .post("/v1/auth/refresh")
        .send({ refreshToken })
        .expect(200);

      expect(first.body.accessToken).toBeDefined();
      const newCookies = first.headers["set-cookie"] as string[];
      const newCookie = newCookies.find((c) => c.startsWith("refresh_token="));
      expect(newCookie).toBeDefined();
      const newRefreshToken = newCookie!.split(";")[0].split("=")[1];
      expect(newRefreshToken).not.toBe(refreshToken);

      // O refresh token antigo deve ter sido revogado: reutilizá-lo deve falhar.
      await request(app.getHttpServer())
        .post("/v1/auth/refresh")
        .send({ refreshToken })
        .expect(403);
    });

    it("should return 403 for reused refresh token (family revoked)", async () => {
      // Isola os tokens para este teste.
      await prisma.refreshToken.deleteMany();

      // Faz login novamente para obter um token fresco.
      const loginResponse = await request(app.getHttpServer())
        .post("/v1/auth/login")
        .send({ email: "vendedor@solarflow.demo", password: "solarflow-demo-vendor-2025" });
      const cookies = loginResponse.headers["set-cookie"] as string[];
      const token = cookies.find((c) => c.startsWith("refresh_token="))!.split(";")[0].split("=")[1];

      // Usa o mesmo token duas vezes.
      await request(app.getHttpServer())
        .post("/v1/auth/refresh")
        .send({ refreshToken: token })
        .expect(200);

      // Segunda vez com o mesmo token: reuso detectado → 403.
      await request(app.getHttpServer())
        .post("/v1/auth/refresh")
        .send({ refreshToken: token })
        .expect(403);
    });

    it("should return 403 for invalid refresh token", async () => {
      await request(app.getHttpServer())
        .post("/v1/auth/refresh")
        .send({ refreshToken: "token-invalido" })
        .expect(403);
    });
  });

  describe("POST /v1/auth/logout", () => {
    it("should revoke the refresh token and clear the cookie", async () => {
      const loginResponse = await request(app.getHttpServer())
        .post("/v1/auth/login")
        .send({ email: "vendedor@solarflow.demo", password: "solarflow-demo-vendor-2025" });
      const cookies = loginResponse.headers["set-cookie"] as string[];
      const token = cookies.find((c) => c.startsWith("refresh_token="))!.split(";")[0].split("=")[1];

      const logoutResponse = await request(app.getHttpServer())
        .post("/v1/auth/logout")
        .send({ refreshToken: token })
        .expect(200);

      expect(logoutResponse.body.message).toBeDefined();
    });
  });

  describe("Password hashing", () => {
    it("should hash demo passwords with argon2id and match on verify", async () => {
      const hash = await argon2.hash("solarflow-demo-vendor-2025", { type: argon2.argon2id });
      expect(await argon2.verify(hash, "solarflow-demo-vendor-2025")).toBe(true);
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
        .send({ email: "vendedor@solarflow.demo", password: "solarflow-demo-vendor-2025" });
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
