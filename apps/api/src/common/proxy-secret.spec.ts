import express from "express";
import request from "supertest";
import { describe, it } from "vitest";
import { requireProxySecret } from "./proxy-secret";

const secret = "segredo-ficticio-com-mais-de-32-caracteres";
const app = express();
app.use(requireProxySecret(secret));
app.use((_req, res) => void res.sendStatus(200));

describe("requireProxySecret", () => {
  it("accepts only calls that carry the site secret", async () => {
    await request(app).get("/v1/distributors").expect(403);
    await request(app).get("/v1/distributors").set("x-proxy-secret", "errado").expect(403);
    await request(app).get("/docs").expect(403);
    await request(app).get("/v1/distributors").set("x-proxy-secret", secret).expect(200);
  });

  it("keeps the health check open for the hosting platform", async () => {
    await request(app).get("/v1/health").expect(200);
    await request(app).get("/v1/health/../distributors").expect(403);
  });
});
