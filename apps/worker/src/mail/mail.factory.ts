/**
 * SES quando AWS_SES_REGION e AWS_SES_FROM_EMAIL estão definidos; caso
 * contrário, a caixa de saída local.
 */

import { DemoMailAdapter } from "./demo-mail.adapter.js";
import { SesMailAdapter } from "./ses-mail.adapter.js";
import type { MailPort } from "./mail.port.js";

export function createMailAdapter(): MailPort {
  const region = process.env["AWS_SES_REGION"];
  const from = process.env["AWS_SES_FROM_EMAIL"];
  return region && from ? new SesMailAdapter(region, from) : new DemoMailAdapter();
}
