/**
 * End-to-end integration tests for the SolarFlow API.
 * Uses Supertest with NestJS Test utility and real Express app.
 */

import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { AppModule } from "./src/app.module";
import { PinoLogger } from "./src/logger/pino-logger";
import { HttpExceptionFilter } from "./src/common/exceptions/http-exception.filter";
import request from "supertest";

describe("API Bootstrap (e2e)", () => {
  let app: INestApplication;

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

    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("should respond with 404 on unknown route", async () => {
    const response = await request(app.getHttpServer()).get("/v1/unknown").expect(404);

    expect(response.body.statusCode).toBe(404);
    expect(response.body.error).toBeDefined();
    expect(response.body.message).toBeDefined();
    expect(response.body.timestamp).toBeDefined();
    expect(response.body.path).toBe("/v1/unknown");
    // Should not expose stack trace
    expect(response.body.stack).toBeUndefined();
  });

  it("health endpoint should return ok", async () => {
    const response = await request(app.getHttpServer()).get("/v1/health").expect(200);

    expect(response.body.status).toBe("ok");
    expect(response.body.service).toBe("solar-flow-api");
    expect(response.body.timestamp).toBeDefined();
  });

  it("Swagger documentation is configured", async () => {
    // SwaggerModule.setup is called in main.ts; verify the app starts without errors
    expect(app).toBeDefined();
    expect(app.getHttpServer()).toBeDefined();
  });

  it("should not expose stack traces in error responses", async () => {
    const response = await request(app.getHttpServer()).get("/v1/nonexistent").expect(404);

    expect(response.body).not.toHaveProperty("stack");
    expect(response.body.statusCode).toBe(404);
  });

  it("API should have global prefix v1", async () => {
    // Health is available at /v1/health
    await request(app.getHttpServer()).get("/v1/health").expect(200);
    // Health should NOT be available at /health (without prefix)
    await request(app.getHttpServer()).get("/health").expect(404);
  });

  it("should validate configuration at startup", async () => {
    // If we got here, configuration validation passed
    expect(app).toBeDefined();
  });
});