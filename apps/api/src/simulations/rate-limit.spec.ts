/**
 * Per IP limit of POST /v1/simulations, against a real Redis.
 */

import { ValidationPipe, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import Redis from "ioredis";
import request from "supertest";
import { vi } from "vitest";
import { AppModule } from "../app.module";

// ConfigModule reads the environment when AppModule is imported.
const previous = vi.hoisted(() => {
  const value = process.env["SIMULATION_RATE_LIMIT_MAX_REQUESTS"];
  process.env["SIMULATION_RATE_LIMIT_MAX_REQUESTS"] = "2";
  return value;
});

const REDIS_URL = process.env["REDIS_URL"] ?? "redis://localhost:6379";

async function clearCounters(): Promise<void> {
  const redis = new Redis(REDIS_URL);
  const keys = await redis.keys("solarflow:rate_limit:*");
  if (keys.length) await redis.del(...keys);
  await redis.quit();
}

describe("Simulation rate limit", () => {
  let app: INestApplication;

  beforeAll(async () => {
    await clearCounters();
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
    app.setGlobalPrefix("v1");
    await app.init();
  });

  afterAll(async () => {
    process.env["SIMULATION_RATE_LIMIT_MAX_REQUESTS"] = previous;
    await app.close();
    await clearCounters();
  });

  // An empty body is rejected by validation, so nothing is written to the database.
  const post = (path: string) => request(app.getHttpServer()).post(path).send({});

  it("answers 429 after the limit, on any spelling of the path", async () => {
    for (let i = 0; i < 2; i++) expect((await post("/v1/simulations")).status).not.toBe(429);

    const blocked = await post("/v1/simulations");
    expect(blocked.status).toBe(429);
    expect(blocked.headers["ratelimit-limit"]).toBe("2");
    const others = ["/v1/simulations/", "/v1/SIMULATIONS", "/V1/simulations"];
    const statuses = [];
    for (const path of others) statuses.push((await post(path)).status);
    expect(statuses).toEqual([429, 429, 429]);
  });

  it("limits neither reading a simulation nor the proposal quota", async () => {
    await request(app.getHttpServer()).get("/v1/simulations/pub_inexistente").expect(404);

    const lead = await post("/v1/leads");
    expect(lead.status).not.toBe(429);
    expect(lead.headers["ratelimit-limit"]).not.toBe("2");
  });

  it("gives an expiry back to a counter that lost it", async () => {
    const redis = new Redis(REDIS_URL);
    const [key] = await redis.keys("solarflow:rate_limit:simulations:*");
    await redis.persist(key!);
    await post("/v1/simulations");
    expect(await redis.ttl(key!)).toBeGreaterThan(0);
    await redis.quit();
  });
});
