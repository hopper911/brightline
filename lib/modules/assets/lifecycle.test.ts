import { describe, expect, it } from "vitest";
import { assertMediaStatusTransition, canRetryFailed } from "./lifecycle";
import { AppError } from "@/lib/shared/errors/app-error";

describe("asset lifecycle", () => {
  it("allows PENDING → UPLOADING → UPLOADED → PROCESSING → READY", () => {
    expect(() => assertMediaStatusTransition("PENDING", "UPLOADING")).not.toThrow();
    expect(() => assertMediaStatusTransition("UPLOADING", "UPLOADED")).not.toThrow();
    expect(() => assertMediaStatusTransition("UPLOADED", "PROCESSING")).not.toThrow();
    expect(() => assertMediaStatusTransition("PROCESSING", "READY")).not.toThrow();
  });

  it("rejects READY → PROCESSING", () => {
    expect(() => assertMediaStatusTransition("READY", "PROCESSING")).toThrow(AppError);
  });

  it("marks FAILED as retry-eligible", () => {
    expect(canRetryFailed("FAILED")).toBe(true);
    expect(canRetryFailed("READY")).toBe(false);
  });
});
