/**
 * Fabrica o adaptador de e-mail de acordo com o ambiente.
 * Produção: AWS SES quando AWS_SES_REGION e AWS_SES_FROM_EMAIL estão definidos.
 * Demo: caixa de saída local restrita de teste (sem e-mail real).
 */

import type { MailPort } from "./mail.port.js";
import { DemoMailAdapter } from "./demo-mail.adapter.js";
import { SesMailAdapter } from "./ses-mail.adapter.js";

export function createMailAdapter(): MailPort {
  const region = process.env["AWS_SES_REGION"];
  const from = process.env["AWS_SES_FROM_EMAIL"];
  if (region && from) {
    return new SesMailAdapter(region, from);
  }
  return new DemoMailAdapter();
}
