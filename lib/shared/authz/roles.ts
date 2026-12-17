/**
 * Studio OS authorization foundation (Day 3 + Day 11 matrix).
 * Encodes the Day 2 role matrix without PlatformUser cutover.
 */

import { authorizationError } from "@/lib/shared/errors/app-error";

export type StudioOsRole =
  | "administrator"
  | "studio_operator"
  | "photographer"
  | "client"
  | "automation"
  | "visitor";

export type AuthzActor = {
  role: StudioOsRole;
  subjectId?: string;
  galleryId?: string;
  packageId?: string;
  projectId?: string;
  clientId?: string;
  invoiceId?: string;
};

export type ResourceType =
  | "lead"
  | "client"
  | "project"
  | "task"
  | "gallery"
  | "asset"
  | "invoice"
  | "package"
  | "approval"
  | "ai_execution"
  | "automation_run"
  | "analytics"
  | "csv_export";

export type ResourceRef = {
  type: ResourceType;
  id?: string;
  projectId?: string;
  galleryId?: string;
  clientId?: string;
  packageId?: string;
  invoiceId?: string;
};

export type AuthzAction =
  | "read"
  | "create"
  | "update"
  | "publish"
  | "approve"
  | "download"
  | "retry"
  | "export";

const STAFF: StudioOsRole[] = ["administrator", "studio_operator", "photographer"];

export function isStaff(role: StudioOsRole): boolean {
  return STAFF.includes(role);
}

function clientOwns(actor: AuthzActor, resource: ResourceRef): boolean {
  if (resource.type === "gallery" && actor.galleryId && resource.galleryId) {
    return actor.galleryId === resource.galleryId;
  }
  if (resource.type === "package" && actor.packageId && (resource.id || resource.packageId)) {
    return actor.packageId === (resource.id ?? resource.packageId);
  }
  if (resource.type === "invoice" && actor.invoiceId && (resource.id || resource.invoiceId)) {
    return actor.invoiceId === (resource.id ?? resource.invoiceId);
  }
  if (resource.type === "client" && actor.clientId && (resource.id || resource.clientId)) {
    return actor.clientId === (resource.id ?? resource.clientId);
  }
  if (
    resource.type === "approval" &&
    actor.galleryId &&
    resource.galleryId &&
    actor.galleryId === resource.galleryId
  ) {
    return true;
  }
  return false;
}

export function canReadResource(actor: AuthzActor, resource: ResourceRef): boolean {
  if (actor.role === "visitor") return false;
  if (actor.role === "administrator" || actor.role === "studio_operator") return true;
  if (actor.role === "photographer") {
    return ["project", "asset", "gallery", "package", "task", "approval"].includes(
      resource.type
    );
  }
  if (actor.role === "automation") {
    return ["project", "lead", "client", "task", "automation_run"].includes(resource.type);
  }
  if (actor.role === "client") {
    return clientOwns(actor, resource);
  }
  return false;
}

export function canWriteResource(actor: AuthzActor, resource: ResourceRef): boolean {
  if (actor.role === "visitor" || actor.role === "client") return false;
  if (actor.role === "automation") {
    return resource.type === "project" || resource.type === "lead" || resource.type === "task";
  }
  if (actor.role === "photographer") {
    return ["project", "asset", "gallery", "package", "task"].includes(resource.type);
  }
  return actor.role === "administrator" || actor.role === "studio_operator";
}

export function canPerformAction(
  actor: AuthzActor,
  action: AuthzAction,
  resource: ResourceRef
): boolean {
  switch (action) {
    case "read":
      return canReadResource(actor, resource);
    case "create":
    case "update":
      return canWriteResource(actor, resource);
    case "publish":
      return (
        (actor.role === "administrator" || actor.role === "studio_operator") &&
        ["gallery", "package", "invoice"].includes(resource.type)
      );
    case "approve":
      if (actor.role === "client") {
        return resource.type === "approval" && clientOwns(actor, resource);
      }
      return actor.role === "administrator" || actor.role === "studio_operator";
    case "download":
      if (actor.role === "client") {
        return (
          (resource.type === "package" || resource.type === "asset") &&
          clientOwns(actor, {
            ...resource,
            type: resource.type === "asset" ? "package" : resource.type,
          })
        );
      }
      return isStaff(actor.role) || actor.role === "administrator";
    case "retry":
      return (
        (actor.role === "administrator" || actor.role === "studio_operator") &&
        (resource.type === "automation_run" || resource.type === "ai_execution")
      );
    case "export":
      return (
        (actor.role === "administrator" || actor.role === "studio_operator") &&
        (resource.type === "analytics" || resource.type === "csv_export")
      );
    default:
      return false;
  }
}

export function requireWrite(actor: AuthzActor, resource: ResourceRef): void {
  if (!canWriteResource(actor, resource)) {
    throw authorizationError();
  }
}

export function requireRead(actor: AuthzActor, resource: ResourceRef): void {
  if (!canReadResource(actor, resource)) {
    throw authorizationError();
  }
}

export function requireAction(
  actor: AuthzActor,
  action: AuthzAction,
  resource: ResourceRef
): void {
  if (!canPerformAction(actor, action, resource)) {
    throw authorizationError();
  }
}

/** Cross-client isolation: unrelated client must not read owned resources. */
export function assertClientIsolation(
  actor: AuthzActor,
  resource: ResourceRef
): void {
  if (actor.role !== "client") return;
  if (!canReadResource(actor, resource)) {
    throw authorizationError();
  }
}
