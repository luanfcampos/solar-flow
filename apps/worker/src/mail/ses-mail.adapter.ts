/** Envio por AWS SES. */

import { SendEmailCommand, SESClient } from "@aws-sdk/client-ses";
import { MAIL_SUBJECT, MailUncertainError, mailBody, type MailPort } from "./mail.port.js";

export class SesMailAdapter implements MailPort {
  private readonly client: SESClient;

  constructor(
    region: string,
    private readonly from: string,
  ) {
    // Sem novas tentativas internas: um timeout poderia reenviar a mensagem.
    this.client = new SESClient({ region, maxAttempts: 1 });
  }

  async sendProposalLink(to: string, proposalLink: string): Promise<void> {
    try {
      await this.client.send(
        new SendEmailCommand({
          Source: this.from,
          Destination: { ToAddresses: [to] },
          Message: {
            Subject: { Data: MAIL_SUBJECT },
            Body: { Text: { Data: mailBody(proposalLink) } },
          },
        }),
      );
    } catch (err) {
      // Sem resposta HTTP não há como saber se o SES recebeu a mensagem.
      // Falha de credenciais acontece antes do envio e pode ser repetida.
      const { name, $metadata } = err as { name?: string; $metadata?: { httpStatusCode?: number } };
      if (name !== "CredentialsProviderError" && $metadata?.httpStatusCode === undefined) {
        throw new MailUncertainError("SES did not answer");
      }
      throw err;
    }
  }
}
