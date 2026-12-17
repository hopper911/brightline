import { describe, expect, it } from "vitest";
import {
  AppError,
  authenticationError,
  authorizationError,
  invalidStateTransitionError,
  toHttpStatus,
  toPublicErrorBody,
  validationError,
} from "./app-error";

describe("AppError", () => {
  it("maps validation to 422", () => {
    const err = validationError("bad");
    expect(err.httpStatus).toBe(422);
    expect(toHttpStatus(err)).toBe(422);
  });

  it("never exposes unknown errors as stack", () => {
    const body = toPublicErrorBody(new Error("secret stack"));
    expect(body.error.code).toBe("INTERNAL");
    expect(body.error.message).toBe("An unexpected error occurred");
    expect(JSON.stringify(body)).not.toContain("secret stack");
  });

  it("preserves AppError public fields", () => {
    const err = invalidStateTransitionError("A", "B", "corr-1");
    expect(err).toBeInstanceOf(AppError);
    expect(toPublicErrorBody(err).error.correlationId).toBe("corr-1");
    expect(authenticationError().httpStatus).toBe(401);
    expect(authorizationError().httpStatus).toBe(403);
  });
});
