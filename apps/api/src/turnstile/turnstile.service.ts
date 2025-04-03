/**
 * Serviço de validação do Cloudflare Turnstile.
 * Em produção, verifica o token do Turnstile com a API do Cloudflare antes de
 * aceitar o pedido de proposta. Em modo demo (sem TURNSTILE_SECRET_KEY), o
 * token é aceito sem validação externa.
 */

import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name);
  private readonly secretKey: string | undefined;

  constructor(private readonly configService: ConfigService) {
    this.secretKey = this.configService.get<string>("turnstileSecretKey");
  }

  /**
   * Valida o token do Turnstile. Retorna true se a validação for bem-sucedida
   * ou se não houver secret key configurada (modo demo/local).
   *
   * @param token - Token do Turnstile fornecido pelo frontend
   * @param remoteIp - IP do remetente (opcional)
   */
  async validate(token?: string, remoteIp?: string): Promise<boolean> {
    if (!this.secretKey) {
      // Modo demo/local: sem Turnstile configurado, aceita sem validação externa.
      this.logger.debug("Turnstile não configurado: validação ignorada (demo)");
      return true;
    }

    if (!token) {
      this.logger.warn("Turnstile token não informado");
      return false;
    }

    try {
      const formData = new URLSearchParams();
      formData.set("secret", this.secretKey);
      formData.set("response", token);
      if (remoteIp) {
        formData.set("remoteip", remoteIp);
      }

      const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        body: formData,
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      });

      const json = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
      if (!json.success) {
        this.logger.warn("Turnstile validação falhou", {
          errorCodes: json["error-codes"],
        });
        return false;
      }
      return true;
    } catch (err) {
      this.logger.warn("Erro ao validar Turnstile", {
        message: err instanceof Error ? err.message : String(err),
      });
      return false;
    }
  }
}
