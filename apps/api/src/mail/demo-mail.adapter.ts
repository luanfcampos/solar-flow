/**
 * Adaptador de e-mail simulado (modo demo).
 * Não envia e-mail real: grava a mensagem em uma caixa de saída restrita de
 * teste (arquivo local em private/outbox) para inspeção durante o desenvolvimento.
 */

import { appendFileSync, mkdirSync } from "fs";
import { join } from "path";
import { MailPort } from "./mail.port";
import { privateDir } from "../common/private-dir";

const OUTBOX_DIR = join(privateDir(), "outbox");

function ensureOutboxDir(): void {
  mkdirSync(OUTBOX_DIR, { recursive: true });
}

export class DemoMailAdapter implements MailPort {
  async sendProposalLink(to: string, proposalLink: string): Promise<{ messageId: string }> {
    ensureOutboxDir();
    const messageId = `demo-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const at = new Date().toISOString();
    const record = `--- Demo email (no real delivery) ---\n` +
      `Message-ID: ${messageId}\n` +
      `To: ${to}\n` +
      `Subject: SolarFlow - sua proposta está pronta\n` +
      `Sent-At: ${at}\n` +
      `Proposal-Link: ${proposalLink}\n` +
      `\n` +
      `Olá,\n` +
      `Sua proposta de simulação fotovoltaica está pronta para download.\n` +
      `Acesse: ${proposalLink}\n` +
      `O link é válido por sete dias.\n` +
      `\n` +
      `SolarFlow - estimativa educacional.\n` +
      `------------------------------------------------------------\n\n`;
    appendFileSync(join(OUTBOX_DIR, "outbox.log"), record);
    return { messageId };
  }
}
