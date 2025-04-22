/**
 * Global HTTP exception filter.
 * Returns consistent error responses without stack traces or SQL details.
 */

import * as Sentry from "@sentry/nestjs";
import type { ExceptionFilter, ArgumentsHost } from "@nestjs/common";
import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";

export interface ErrorResponse {
  statusCode: number;
  error: string;
  message: string | string[];
  timestamp: string;
  path: string;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest();

    let statusCode: number;
    let error: string;
    let message: string | string[];

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === "string") {
        message = exceptionResponse;
        error = HttpStatus[statusCode] as string;
      } else {
        const res = exceptionResponse as Record<string, unknown>;
        message =
          (res["message"] as string | string[]) ||
          exception.message ||
          "Error";
        error = (res["error"] as string) || (HttpStatus[statusCode] as string);
      }
    } else if (exception instanceof Error) {
      statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
      error = "Internal Server Error";
      message = "An unexpected error occurred";

      // Log the full error internally but never expose it to the client
      this.logger.error(
        `Unhandled exception: ${exception.message}`,
        exception.stack,
        HttpExceptionFilter.name,
      );
    } else {
      statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
      error = "Internal Server Error";
      message = "An unexpected error occurred";

      this.logger.error(
        `Unhandled exception: ${String(exception)}`,
        undefined,
        HttpExceptionFilter.name,
      );
    }

    // Sem efeito quando o Sentry não foi iniciado.
    if (statusCode >= 500) Sentry.captureException(exception);

    const errorResponse: ErrorResponse = {
      statusCode,
      error,
      message,
      timestamp: new Date().toISOString(),
      path: request.url as string,
    };

    response.status(statusCode).json(errorResponse);
  }
}