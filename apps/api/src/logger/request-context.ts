/**
 * Identificador por requisição, disponível a todos os logs sem repassá-lo por
 * parâmetro. A linha de acesso registra só o caminho, sem a query (que pode
 * conter o token de download).
 */

import { AsyncLocalStorage } from "async_hooks";
import { randomUUID } from "crypto";
import type { NextFunction, Request, Response } from "express";

const storage = new AsyncLocalStorage<string>();
const VALID_ID = /^[A-Za-z0-9-]{8,64}$/;

export const currentRequestId = (): string | undefined => storage.getStore();

export function requestContext(log: (message: string) => void) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const received = req.header("x-request-id");
    const id = received && VALID_ID.test(received) ? received : randomUUID();
    const path = req.originalUrl.split("?")[0];
    const started = Date.now();
    res.setHeader("X-Request-Id", id);
    res.on("finish", () => {
      storage.run(id, () =>
        log(`${req.method} ${path} ${res.statusCode} ${Date.now() - started}ms`),
      );
    });
    storage.run(id, next);
  };
}
