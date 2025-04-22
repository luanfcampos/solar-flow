/**
 * Remove de um evento do Sentry o que pode identificar uma pessoa: corpo,
 * cabeçalhos, cookies, query, usuário, endereços de e-mail e números longos.
 */

const EMAIL = /[^\s@<>"'/]+@[^\s@<>"'/]+\.[A-Za-z]{2,}/g;
const LONG_NUMBER = /\+?\d[\d ()-]{8,}\d/g;
const QUERY = /\?[^\s"']*/g;

const clean = (value: string): string =>
  value.replace(QUERY, "").replace(EMAIL, "[e-mail]").replace(LONG_NUMBER, "[número]");

interface ScrubbableEvent {
  request?: { url?: string; method?: string } | undefined;
  user?: unknown;
  breadcrumbs?: unknown;
  extra?: unknown;
  message?: unknown;
  exception?: { values?: Array<{ value?: string }> } | undefined;
}

export function scrubEvent<T>(event: T): T {
  const e = event as ScrubbableEvent;
  if (e.request) {
    e.request = {
      ...(e.request.method ? { method: e.request.method } : {}),
      ...(e.request.url ? { url: clean(e.request.url) } : {}),
    };
  }
  delete e.user;
  delete e.extra;
  delete e.breadcrumbs;
  if (typeof e.message === "string") e.message = clean(e.message);
  for (const item of e.exception?.values ?? []) {
    if (item.value) item.value = clean(item.value);
  }
  return event;
}
