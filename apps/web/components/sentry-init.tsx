"use client";

import { useEffect } from "react";

import { scrubEvent } from "../lib/sentry-scrub";

/** Carrega o Sentry no navegador apenas quando há DSN configurado. */
export function SentryInit() {
  useEffect(() => {
    const dsn = process.env["NEXT_PUBLIC_SENTRY_DSN"];
    if (!dsn) return;
    void import("@sentry/nextjs").then((Sentry) =>
      Sentry.init({ dsn, sendDefaultPii: false, beforeSend: (event) => scrubEvent(event) }),
    );
  }, []);
  return null;
}
