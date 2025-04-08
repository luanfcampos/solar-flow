/**
 * Diretório privado do modo demo, compartilhado com o worker. Resolvido a
 * partir deste arquivo para não depender do diretório de execução.
 */

import { resolve } from "path";

export function privateDir(): string {
  return process.env["STORAGE_PRIVATE_DIR"] ?? resolve(__dirname, "../../../../private");
}
