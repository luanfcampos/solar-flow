/**
 * Modo demo: grava a mensagem na caixa de saída local, sem envio real.
 */

import { appendFileSync, mkdirSync } from "fs";
import { join } from "path";
import { privateDir } from "../private-dir.js";
import { MAIL_SUBJECT, mailBody, type MailPort } from "./mail.port.js";

export class DemoMailAdapter implements MailPort {
  async sendProposalLink(to: string, proposalLink: string): Promise<void> {
    const dir = join(privateDir(), "outbox");
    mkdirSync(dir, { recursive: true });
    appendFileSync(
      join(dir, "outbox.log"),
      `--- Demo email (no real delivery) ---\nTo: ${to}\nSubject: ${MAIL_SUBJECT}\n` +
        `Sent-At: ${new Date().toISOString()}\nProposal-Link: ${proposalLink}\n\n` +
        `${mailBody(proposalLink)}\n\n`,
    );
  }
}
