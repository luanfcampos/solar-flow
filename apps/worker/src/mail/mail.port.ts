/** Porta de envio de e-mail do worker. */

export interface MailPort {
  sendProposalLink(to: string, proposalLink: string): Promise<void>;
}

/** O provedor pode ou não ter aceitado a mensagem: não reenviar sem reconciliar. */
export class MailUncertainError extends Error {}

export const MAIL_SUBJECT = "SolarFlow - sua proposta está pronta";

export function mailBody(proposalLink: string): string {
  return (
    `Olá,\n\nSua proposta de simulação fotovoltaica está pronta para download.\n` +
    `Acesse: ${proposalLink}\n` +
    `O link é válido por sete dias.\n\nSolarFlow - estimativa educacional.`
  );
}
