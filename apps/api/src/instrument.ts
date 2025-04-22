/** Sentry opcional: só é ligado quando SENTRY_DSN está definido. */

import * as Sentry from "@sentry/nestjs";
import { scrubEvent } from "./logger/sentry-scrub";

if (process.env["SENTRY_DSN"]) {
  Sentry.init({
    dsn: process.env["SENTRY_DSN"],
    sendDefaultPii: false,
    beforeSend: (event) => scrubEvent(event),
  });
}
