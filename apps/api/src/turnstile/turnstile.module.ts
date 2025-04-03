/**
 * Módulo de Turnstile.
 * Fornece o TurnstileService para validação de tokens do Cloudflare Turnstile.
 */

import { Module } from "@nestjs/common";
import { TurnstileService } from "./turnstile.service";

@Module({
  providers: [TurnstileService],
  exports: [TurnstileService],
})
export class TurnstileModule {}
