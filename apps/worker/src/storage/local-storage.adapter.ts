/**
 * Adaptador de armazenamento privado local (modo demo).
 * Grava PDFs em um diretório privado do sistema de arquivos local, sem
 * bucket público. O URL retornado aponta para o endpoint da própria
 * aplicação, que controla a autorização.
 */

import type { StoragePort } from "./storage.port.js";
import { dirname, join } from "path";
import { mkdirSync, writeFileSync } from "fs";

function defaultDir(): string {
  return process.env["STORAGE_PRIVATE_DIR"] ?? join(process.cwd(), "private", "proposals");
}

function pdfKey(key: string): string {
  return key.toLowerCase().endsWith(".pdf") ? key : `${key}.pdf`;
}

export class LocalStorageAdapter implements StoragePort {
  private readonly dir: string;

  constructor(dir?: string) {
    this.dir = dir ?? defaultDir();
    mkdirSync(this.dir, { recursive: true });
  }

  async upload(key: string, buffer: Buffer, _contentType: string): Promise<{ key: string; path: string }> {
    const path = join(this.dir, pdfKey(key));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, buffer);
    return { key, path };
  }

  async getSignedUrl(key: string, expiresInSeconds: number): Promise<string> {
    const base = process.env["API_URL"] ?? "http://localhost:3333";
    return `${base}/v1/proposals/download/${encodeURIComponent(key)}?ttl=${expiresInSeconds}`;
  }
}
