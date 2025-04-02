/**
 * Serviço de envio de e-mail de propostas.
 * Usa o MailPort (demo: caixa de saída local; produção: AWS SES) para enviar
 * o link da aplicação ao solicitante. O link é válido por sete dias.
 */

import { Injectable, Logger } from "@nestjs/common";
import { createMailAdapter } from "./mail.factory";
import type { MailPort } from "./mail.port";

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly mail: MailPort;

  constructor() {
    this.mail = createMailAdapter();
  }

  /**
   * Envia o link da proposta ao solicitante.
   * Em modo demo, grava a mensagem na caixa de saída local (sem e-mail real).
   *
   * @param to - E-mail do destinatário
   * @param proposalLink - Link da aplicação para acompanhar/baixar a proposta
   */
  async sendProposalLink(to: string, proposalLink: string): Promise<void> {
    const { messageId } = await this.mail.sendProposalLink(to, proposalLink);
    this.logger.log("Proposal link email queued (demo outbox)", {
      messageId,
      to,
    });
  }
}
