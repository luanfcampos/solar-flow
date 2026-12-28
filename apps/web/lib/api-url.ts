/**
 * Endereço da API. Com API_PROXY_URL definida (ver next.config.ts), o navegador
 * chama o próprio site, que repassa /v1 à API: o cookie de sessão fica no mesmo
 * domínio. No servidor não há domínio próprio, então a chamada vai direto.
 */

const publicUrl = process.env["NEXT_PUBLIC_API_URL"] ?? "http://localhost:3333";

export const API_URL =
  typeof window === "undefined" ? (process.env["API_PROXY_URL"]?.replace(/\/$/, "") ?? publicUrl) : publicUrl;

const proxySecret = typeof window === "undefined" ? process.env["PROXY_SECRET"] : undefined;

/** Identifica o servidor do site na chamada direta; no navegador, o middleware faz isso. */
export const SERVER_HEADERS: Record<string, string> = proxySecret ? { "x-proxy-secret": proxySecret } : {};
