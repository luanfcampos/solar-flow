/**
 * URL assinada curta para o PDF privado no S3. Nunca ultrapassa o prazo
 * restante do link da proposta.
 */

import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const MAX_SECONDS = 300;

/** Retorna null quando o S3 não está configurado (modo demo). */
export async function signedProposalUrl(id: string, expiresAt: Date): Promise<string | null> {
  const bucket = process.env["AWS_S3_BUCKET"];
  const region = process.env["AWS_REGION"];
  if (!bucket || !region) return null;

  const remaining = Math.floor((expiresAt.getTime() - Date.now()) / 1000);
  return getSignedUrl(
    new S3Client({ region }),
    new GetObjectCommand({
      Bucket: bucket,
      Key: `proposals/${id}.pdf`,
      ResponseContentDisposition: `attachment; filename="${id}.pdf"`,
    }),
    { expiresIn: Math.max(1, Math.min(MAX_SECONDS, remaining)) },
  );
}
