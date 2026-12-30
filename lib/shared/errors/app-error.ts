/**
 * Studio OS shared application errors (Day 3 foundation).
 * Safe public messages only — never attach secrets or stack traces to clients.
 */

export type AppErrorCode =
  | "VALIDATION"
  | "AUTHENTICATION"
  | "AUTHORIZATION"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INVALID_STATE_TRANSITION"
  | "INTEGRATION"
  | "CONFIGURATION"
  | "INTERNAL";

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly httpStatus: number;
  readonly publicMessage: string;
  readonly correlationId?: string;
  readonly retryable: boolean;
  readonly details?: unknown;

  constructor(opts: {
    code: AppErrorCode;
    publicMessage: string;
    httpStatus: number;
    retryable?: boolean;
    correlationId?: string;
    details?: unknown;
    cause?: unknown;
  }) {
    super(opts.publicMessage);
    this.name = "AppError";
    this.code = opts.code;
    this.publicMessage = opts.publicMessage;
    this.httpStatus = opts.httpStatus;
    this.retryable = opts.retryable ?? false;
    this.correlationId = opts.correlationId;
    this.details = opts.details;
    if (opts.cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = opts.cause;
    }
  }
}

export function validationError(message: string, details?: unknown, correlationId?: string) {
  return new AppError({
    code: "VALIDATION",
    publicMessage: message,
    httpStatus: 422,
    details,
    correlationId,
  });
}

export function authenticationError(message = "Authentication required", correlationId?: string) {
  return new AppError({
    code: "AUTHENTICATION",
    publicMessage: message,
    httpStatus: 401,
    correlationId,
  });
}

export function authorizationError(message = "Not authorized", correlationId?: string) {
  return new AppError({
    code: "AUTHORIZATION",
    publicMessage: message,
    httpStatus: 403,
    correlationId,
  });
}

export function notFoundError(message = "Not found", correlationId?: string) {
  return new AppError({
    code: "NOT_FOUND",
    publicMessage: message,
    httpStatus: 404,
    correlationId,
  });
}

export function conflictError(message: string, correlationId?: string) {
  return new AppError({
    code: "CONFLICT",
    publicMessage: message,
    httpStatus: 409,
    correlationId,
  });
}

export function invalidStateTransitionError(
  from: string,
  to: string,
  correlationId?: string
) {
  return new AppError({
    code: "INVALID_STATE_TRANSITION",
    publicMessage: `Invalid transition from ${from} to ${to}`,
    httpStatus: 422,
    correlationId,
    details: { from, to },
  });
}

export function toPublicErrorBody(err: unknown, correlationId?: string) {
  if (err instanceof AppError) {
    return {
      error: {
        code: err.code,
        message: err.publicMessage,
        correlationId: err.correlationId ?? correlationId,
      },
    };
  }
  return {
    error: {
      code: "INTERNAL" as const,
      message: "An unexpected error occurred",
      correlationId,
    },
  };
}

export function toHttpStatus(err: unknown): number {
  if (err instanceof AppError) return err.httpStatus;
  return 500;
}
