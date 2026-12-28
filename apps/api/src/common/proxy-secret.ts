/**
 * Na hospedagem, só o site chama a API: ele acrescenta um segredo a cada pedido.
 * Sem essa barreira, quem chama a API direto inventa o próprio IP e escapa dos
 * limites por visitante. A verificação de saúde fica aberta para a hospedagem.
 */

import { createHash, timingSafeEqual } from "crypto";
import type { NextFunction, Request, Response } from "express";

export const PROXY_SECRET_HEADER = "x-proxy-secret";

const digest = (value: string): Buffer => createHash("sha256").update(value).digest();

export function requireProxySecret(secret: string) {
  const expected = digest(secret);
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.path === "/v1/health" || timingSafeEqual(digest(req.get(PROXY_SECRET_HEADER) ?? ""), expected)) {
      next();
      return;
    }
    res.status(403).json({ statusCode: 403, error: "Forbidden", message: "Acesse pelo site" });
  };
}
