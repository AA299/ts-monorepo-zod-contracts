import {
  Catch,
  HttpException,
  HttpStatus,
  type ArgumentsHost,
  type ExceptionFilter,
} from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import type { ApiError } from "@repo/contracts";
import { InjectPinoLogger, PinoLogger } from "nestjs-pino";
import type { IncomingMessage } from "node:http";

/**
 * Global Exception Filter: catches sync & async errors thrown in Guards,
 * Interceptors, Pipes, and async Controller/Service handlers, logs them with
 * the request's correlationId, and returns a typed ApiError JSON payload.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(
    private readonly httpAdapterHost: HttpAdapterHost,
    @InjectPinoLogger(AllExceptionsFilter.name)
    private readonly logger: PinoLogger
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.httpAdapterHost;
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<IncomingMessage & { id?: string }>();

    const correlationId =
      typeof req.id === "string"
        ? req.id
        : typeof req.headers["x-correlation-id"] === "string"
          ? req.headers["x-correlation-id"]
          : undefined;

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const body = this.toApiError(exception, status, correlationId);

    if (status >= 500) {
      this.logger.error({ err: exception, status, correlationId }, body.error);
    } else {
      this.logger.warn({ status, correlationId }, body.error);
    }

    httpAdapter.reply(ctx.getResponse(), body, status);
  }

  private toApiError(
    exception: unknown,
    status: number,
    correlationId?: string
  ): ApiError {
    if (exception instanceof HttpException) {
      const response = exception.getResponse();
      if (typeof response === "object" && response !== null) {
        const record = response as Record<string, unknown>;
        const message =
          typeof record.error === "string"
            ? record.error
            : typeof record.message === "string"
              ? record.message
              : exception.message;
        const issues = Array.isArray(record.issues)
          ? (record.issues as ApiError["issues"])
          : undefined;
        return { error: message, correlationId, issues };
      }
      return {
        error: typeof response === "string" ? response : exception.message,
        correlationId,
      };
    }

    return {
      error:
        status >= 500
          ? "Internal server error"
          : exception instanceof Error
            ? exception.message
            : "Unexpected error",
      correlationId,
    };
  }
}
