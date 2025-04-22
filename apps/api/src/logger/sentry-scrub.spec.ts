import { describe, expect, it } from "vitest";
import { scrubEvent } from "./sentry-scrub";

describe("scrubEvent", () => {
  it("drops personal data and tokens", () => {
    const event = scrubEvent({
      request: {
        url: "/v1/proposals/1/file?token=segredo",
        method: "GET",
        headers: { authorization: "Bearer x" },
        data: { name: "Pessoa Fictícia" },
      },
      user: { ip_address: "127.0.0.1" },
      breadcrumbs: [{ message: "email=a@example.com" }],
      exception: { values: [{ value: "falha para a@example.com, fone +55 31 90000-0000" }] },
    });
    const text = JSON.stringify(event);
    for (const secret of ["segredo", "Bearer", "Fictícia", "127.0.0.1", "@example.com", "90000"]) {
      expect(text).not.toContain(secret);
    }
    expect(event.request.method).toBe("GET");
  });
});
