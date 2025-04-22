/** Sentry no servidor da interface, só quando há DSN. */

import { scrubEvent } from "./lib/sentry-scrub";

export async function register(): Promise<void> {
  const dsn = process.env["NEXT_PUBLIC_SENTRY_DSN"];
  if (!dsn) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.init({ dsn, sendDefaultPii: false, beforeSend: (event) => scrubEvent(event) });
}

export async function onRequestError(...args: unknown[]): Promise<void> {
  if (!process.env["NEXT_PUBLIC_SENTRY_DSN"]) return;
  const Sentry = await import("@sentry/nextjs");
  (Sentry.captureRequestError as (...a: unknown[]) => void)(...args);
}
