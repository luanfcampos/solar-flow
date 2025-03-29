/**
 * Fabrica o adaptador de armazenamento de acordo com o ambiente.
 * Produção: S3 privado quando AWS_S3_BUCKET e AWS_REGION estão definidos.
 * Demo: armazenamento privado local.
 */

import type { StoragePort } from "./storage.port.js";
import { LocalStorageAdapter } from "./local-storage.adapter.js";
import { S3StorageAdapter } from "./s3-storage.adapter.js";

export function createStorageAdapter(): StoragePort {
  const bucket = process.env["AWS_S3_BUCKET"];
  const region = process.env["AWS_REGION"];
  if (bucket && region) {
    return new S3StorageAdapter(bucket, region);
  }
  return new LocalStorageAdapter();
}
