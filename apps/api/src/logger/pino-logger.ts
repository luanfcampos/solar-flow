/**
 * Custom Pino logger for NestJS.
 * Outputs JSON logs with request ID and filters sensitive data.
 * Does not depend on external credentials for local/demo mode.
 * Singleton provider - same instance across the application.
 */

import type { LoggerService } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import pino from "pino";
import type { ConfigService } from "@nestjs/config";

type LogLevel = "fatal" | "error" | "warn" | "info" | "debug" | "trace";

const SENSITIVE_FIELDS = new Set([
  "password",
  "passwordhash",
  "token",
  "refreshtoken",
  "accesstoken",
  "secret",
  "apikey",
  "authorization",
  "cookie",
  "session",
  "email",
  "phone",
]);

/**
 * Recursively redacts sensitive fields from an object.
 * Returns a new object with sensitive values replaced by "[REDACTED]".
 */
function redactSensitive(data: unknown): unknown {
  if (data === null || data === undefined) {
    return data;
  }

  if (Array.isArray(data)) {
    return data.map((item) => redactSensitive(item));
  }

  if (typeof data === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      const lowerKey = key.toLowerCase();
      if (SENSITIVE_FIELDS.has(lowerKey)) {
        result[key] = "[REDACTED]";
      } else {
        result[key] = redactSensitive(value);
      }
    }
    return result;
  }

  return data;
}

/**
 * Pino-based logger implementing NestJS LoggerService.
 * Logs are JSON with optional request ID context.
 */
@Injectable()
export class PinoLogger implements LoggerService {
  private readonly logger: pino.Logger;
  private readonly context?: string;
  private readonly logLevel: LogLevel;
  private requestId?: string;

  constructor(context?: string, configService?: ConfigService) {
    this.context = context;
    this.logLevel = (configService?.get("logLevel") || "info") as LogLevel;

    this.logger = pino({
      level: this.logLevel,
      redact: ["req.headers.authorization", "req.headers.cookie"],
      serializers: {
        req: (req: unknown) => {
          if (!req || typeof req !== "object") return req;
          const r = req as Record<string, unknown>;
          return {
            method: (r as Record<string, unknown>)["method"],
            url: (r as Record<string, unknown>)["url"],
            headers: redactSensitive(
              (r as Record<string, unknown>)["headers"],
            ),
            query: redactSensitive(
              (r as Record<string, unknown>)["query"],
            ),
            params: redactSensitive(
              (r as Record<string, unknown>)["params"],
            ),
          };
        },
        res: (res: unknown) => {
          if (!res || typeof res !== "object") return res;
          const r = res as Record<string, unknown>;
          return {
            statusCode: (r as Record<string, unknown>)["statusCode"],
            headers: redactSensitive(
              (r as Record<string, unknown>)["headers"],
            ),
          };
        },
      },
    });
  }

  /**
   * Sets the request ID from the incoming request context.
   */
  setRequestId(requestId: string): void {
    this.requestId = requestId;
  }

  private writeEntry(
    level: LogLevel,
    message: string,
    context?: string,
    meta?: Record<string, unknown>,
  ): void {
    const logContext = context || this.context || "App";
    const entry: Record<string, unknown> = {
      context: logContext,
      ...(this.requestId ? { requestId: this.requestId } : {}),
    };

    if (meta) {
      Object.assign(entry, redactSensitive(meta));
    }

    (this.logger as Record<LogLevel, (...args: unknown[]) => void>)[level](
      entry,
      message,
    );
  }

  log(message: string, context?: string): void {
    this.writeEntry("info", message, context);
  }

  error(message: string, trace?: string, context?: string): void {
    this.writeEntry(
      "error",
      message,
      context,
      trace ? { trace: redactSensitive(trace) } : undefined,
    );
  }

  warn(message: string, context?: string): void {
    this.writeEntry("warn", message, context);
  }

  debug(message: string, context?: string): void {
    this.writeEntry("debug", message, context);
  }

  verbose(message: string, context?: string): void {
    this.writeEntry("trace", message, context);
  }
}