import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { currentRequestId, requestContext } from "./request-context";

describe("requestContext", () => {
  const lines: Array<{ id?: string; message: string }> = [];
  const app = express();
  app.use(requestContext((message) => lines.push({ id: currentRequestId(), message })));
  app.get("/algo", async (_req, res) => {
    await new Promise((done) => setTimeout(done, 5));
    res.json({ id: currentRequestId() });
  });

  it("propagates the same ID to the handler, header and access log", async () => {
    const res = await request(app).get("/algo?token=segredo").expect(200);
    expect(res.body.id).toBe(res.headers["x-request-id"]);
    expect(lines.at(-1)).toMatchObject({ id: res.body.id });
    expect(lines.at(-1)!.message).toContain("GET /algo 200");
    expect(lines.at(-1)!.message).not.toContain("segredo");
  });

  it("keeps a well formed incoming ID and replaces a hostile one", async () => {
    const kept = await request(app).get("/algo").set("x-request-id", "abc12345-ok");
    expect(kept.headers["x-request-id"]).toBe("abc12345-ok");
    const replaced = await request(app).get("/algo").set("x-request-id", "<script>");
    expect(replaced.headers["x-request-id"]).not.toBe("<script>");
  });
});
