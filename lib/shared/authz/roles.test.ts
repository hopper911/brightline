import { describe, expect, it } from "vitest";
import {
  canReadResource,
  canWriteResource,
  requireWrite,
  type AuthzActor,
} from "./roles";
import { AppError } from "@/lib/shared/errors/app-error";

describe("authz roles", () => {
  const admin: AuthzActor = { role: "administrator" };
  const client: AuthzActor = {
    role: "client",
    galleryId: "gal_1",
    packageId: "pkg_1",
  };
  const automation: AuthzActor = { role: "automation" };

  it("allows admin write on leads", () => {
    expect(canWriteResource(admin, { type: "lead" })).toBe(true);
  });

  it("rejects client write", () => {
    expect(canWriteResource(client, { type: "project" })).toBe(false);
    expect(() => requireWrite(client, { type: "project" })).toThrow(AppError);
  });

  it("scopes client gallery reads", () => {
    expect(
      canReadResource(client, { type: "gallery", galleryId: "gal_1" })
    ).toBe(true);
    expect(
      canReadResource(client, { type: "gallery", galleryId: "gal_other" })
    ).toBe(false);
  });

  it("allows automation project writes but not invoices", () => {
    expect(canWriteResource(automation, { type: "project" })).toBe(true);
    expect(canWriteResource(automation, { type: "invoice" })).toBe(false);
  });
});
