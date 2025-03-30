import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { LocalStorageAdapter } from "./local-storage.adapter.js";

describe("LocalStorageAdapter", () => {
  it("deve armazenar o PDF de forma privada e torná-lo legível", async () => {
    const dir = mkdtempSync(join(tmpdir(), "solarflow-storage-"));
    try {
      const storage = new LocalStorageAdapter(dir);
      const buffer = Buffer.from("conteudo do pdf de teste");
      const { key, path } = await storage.upload("proposals/proposal-001.pdf", buffer, "application/pdf");

      expect(key).toBe("proposals/proposal-001.pdf");
      expect(path).toBe(join(dir, "proposals", "proposal-001.pdf"));
      expect(readFileSync(path)).toEqual(buffer);

      const url = await storage.getSignedUrl(key, 60 * 60 * 24 * 7);
      expect(typeof url).toBe("string");
      expect(url).toContain("/v1/proposals/download/");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
