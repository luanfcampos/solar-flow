import { afterEach, describe, expect, it, vi } from "vitest";
import { signedProposalUrl } from "./s3-download";

describe("signedProposalUrl", () => {
  afterEach(() => vi.unstubAllEnvs());

  const configure = () => {
    vi.stubEnv("AWS_S3_BUCKET", "bucket-ficticio");
    vi.stubEnv("AWS_REGION", "sa-east-1");
    vi.stubEnv("AWS_ACCESS_KEY_ID", "chave-ficticia");
    vi.stubEnv("AWS_SECRET_ACCESS_KEY", "segredo-ficticio");
  };

  it("returns null in demo mode", async () => {
    vi.stubEnv("AWS_S3_BUCKET", "");
    expect(await signedProposalUrl("abc", new Date(Date.now() + 1000))).toBeNull();
  });

  it("caps the URL at five minutes", async () => {
    configure();
    const url = new URL((await signedProposalUrl("abc", new Date(Date.now() + 86_400_000)))!);
    expect(url.pathname).toBe("/proposals/abc.pdf");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
  });

  it("never outlives the proposal link", async () => {
    configure();
    const url = new URL((await signedProposalUrl("abc", new Date(Date.now() + 60_500)))!);
    expect(Number(url.searchParams.get("X-Amz-Expires"))).toBeLessThanOrEqual(60);
  });
});
