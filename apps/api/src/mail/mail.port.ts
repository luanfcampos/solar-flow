/**
 * Porta de envio de e-mail.
 * Em produção usa AWS SES; em modo demo envia para uma caixa de saída local
 * restrita de teste (não envia e-mail real).
 */

export interface MailPort {
  sendProposalLink(to: string, proposalLink: string): Promise<{ messageId: string }>;
}
