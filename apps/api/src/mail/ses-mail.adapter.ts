/**
 * Adaptador de e-mail AWS SES (produção).
 * Usado apenas quando AWS_SES_REGION e AWS_SES_FROM_EMAIL estão definidos.
 */

import { SendEmailCommand, SESClient } from "@aws-sdk/client-ses";
import { MailPort } from "./mail.port";

export class SesMailAdapter implements MailPort {
  private readonly client: SESClient;
  private readonly from: string;

  constructor(region: string, from: string) {
    this.client = new SESClient({ region });
    this.from = from;
  }

  async sendProposalLink(to: string, proposalLink: string): Promise<{ messageId: string }> {
    const command = new SendEmailCommand({
      Source: this.from,
      Destination: { ToAddresses: [to] },
      Message: {
        Subject: { Data: "SolarFlow - sua proposta está pronta" },
        Body: {
          Text: {
            Data: `Olá,\n\nSua proposta de simulação fotovoltaica está pronta para download.\n` +
              `Acesse: ${proposalLink}\n` +
              `O link é válido por sete dias.\n\nSolarFlow - estimativa educacional.`,
          },
        },
      },
    });
    const result = await this.client.send(command);
    return { messageId: result.MessageId ?? "" };
  }
}
