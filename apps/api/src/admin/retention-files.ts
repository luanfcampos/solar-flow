/**
 * Remove os arquivos com dados pessoais de propostas expiradas: os PDFs (S3 ou
 * diretório privado) e os registros da caixa de saída do modo demo.
 */

import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { existsSync, readFileSync, rmSync, writeFileSync } from "fs";
import { join } from "path";
import { privateDir } from "../common/private-dir";

export async function removeProposalFiles(
  proposalIds: ReadonlyArray<string>,
  emails: ReadonlyArray<string>,
): Promise<void> {
  const bucket = process.env["AWS_S3_BUCKET"];
  const region = process.env["AWS_REGION"];
  const s3 = bucket && region ? new S3Client({ region }) : null;

  for (const id of proposalIds) {
    if (s3) {
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: `proposals/${id}.pdf` }));
    } else {
      rmSync(join(privateDir(), "proposals", `${id}.pdf`), { force: true });
    }
  }

  const outbox = join(privateDir(), "outbox", "outbox.log");
  if (emails.length && existsSync(outbox)) {
    const kept = readFileSync(outbox, "utf8")
      .split(/(?=^--- Demo email)/m)
      .filter((record) => !emails.some((email) => record.includes(`To: ${email}\n`)));
    writeFileSync(outbox, kept.join(""));
  }
}
