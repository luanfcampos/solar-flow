/**
 * Módulo de e-mail.
 * Fornece o MailPort (DemoMailAdapter em modo demo, SesMailAdapter em
 * produção) para envio de links de proposta.
 */

import { Module } from "@nestjs/common";
import { MailService } from "./mail.service";

@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
