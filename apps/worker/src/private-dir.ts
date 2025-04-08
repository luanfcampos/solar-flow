/**
 * Diretório privado do modo demo, compartilhado com a API. Resolvido a partir
 * deste arquivo para não depender do diretório de execução.
 */

import { fileURLToPath } from "url";

export function privateDir(): string {
  return (
    process.env["STORAGE_PRIVATE_DIR"] ??
    fileURLToPath(new URL("../../../private", import.meta.url))
  );
}
