/** Adaptadores S3 e SES, sem acesso à AWS. */

import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { SendEmailCommand, SESClient } from "@aws-sdk/client-ses";
import { mockClient } from "aws-sdk-client-mock";
import { beforeEach, describe, expect, it } from "vitest";
import { MailUncertainError } from "./mail/mail.port.js";
import { SesMailAdapter } from "./mail/ses-mail.adapter.js";
import { S3StorageAdapter } from "./storage/s3-storage.adapter.js";

const s3 = mockClient(S3Client);
const ses = mockClient(SESClient);

beforeEach(() => {
  s3.reset();
  ses.reset();
});

describe("adaptadores AWS", () => {
  it("grava o PDF no bucket privado", async () => {
    s3.on(PutObjectCommand).resolves({});
    await new S3StorageAdapter("bucket-ficticio", "sa-east-1").upload(
      "proposals/abc.pdf",
      Buffer.from("pdf"),
      "application/pdf",
    );
    const [call] = s3.commandCalls(PutObjectCommand);
    expect(call!.args[0].input).toMatchObject({
      Bucket: "bucket-ficticio",
      Key: "proposals/abc.pdf",
    });
    expect(call!.args[0].input.ACL).toBeUndefined();
  });

  it("envia o link pelo SES", async () => {
    ses.on(SendEmailCommand).resolves({ MessageId: "1" });
    await new SesMailAdapter("sa-east-1", "envio@example.com").sendProposalLink(
      "destino@example.com",
      "https://example.com/proposta/1",
    );
    expect(ses.commandCalls(SendEmailCommand)).toHaveLength(1);
  });

  it("marca como incerto quando o SES não responde", async () => {
    ses.on(SendEmailCommand).rejects(new Error("timeout"));
    await expect(
      new SesMailAdapter("sa-east-1", "envio@example.com").sendProposalLink(
        "destino@example.com",
        "https://example.com/proposta/1",
      ),
    ).rejects.toBeInstanceOf(MailUncertainError);
  });
});
