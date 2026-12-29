import { createHash, randomBytes } from "node:crypto";
import type { AccountantRequestStatus, AccountantRequestType, Prisma } from "@prisma/client";
import { hashAccountantPassword } from "@/lib/accountant/auth";
import { prisma } from "@/lib/prisma";
import { revokeAccountantSessionRows } from "@/lib/accountant/session-store";
import { BusinessRuleError } from "./entities";

/** Restricted release mode: accountant invitations stay off unless explicitly enabled. */
export function accountantInvitationsEnabled(): boolean {
  return process.env.BUSINESS_ACCOUNTING_ACCOUNTANT_INVITATIONS === "1";
}

const INVITATIONS_DISABLED = "Accountant invitations are disabled in restricted release mode.";

export const REQUEST_TYPES: AccountantRequestType[] = [
  "MISSING_RECEIPT",
  "UNCLEAR_EXPENSE_CLASSIFICATION",
  "MISSING_BANK_STATEMENT",
  "UNRECONCILED_TRANSACTION",
  "MISSING_REGISTRATION_DOCUMENT",
  "TAX_CLARIFICATION",
  "HISTORICAL_EXPENSE_VERIFICATION",
];

export const REQUEST_STATUSES: AccountantRequestStatus[] = ["OPEN", "IN_PROGRESS", "WAITING_ON_OWNER", "RESOLVED", "CLOSED"];

const READ_ONLY_PERMISSIONS = {
  canViewInvoices: true,
  canViewPayments: true,
  canViewExpenses: true,
  canViewTransactions: true,
  canUploadReceipts: false,
  canExportReports: true,
  canDownloadDocuments: true,
  canAddAccountingNotes: false,
  canViewProjectFinancials: false,
  canEditExpenseCategories: false,
  canCreateExpenses: false,
  canEditExpenses: false,
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function ids(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === "string" && v.length > 0);
  if (typeof value === "string" && value) return [value];
  return [];
}

export async function createAccountantInvitation(input: {
  email: unknown;
  legalEntityIds: unknown;
  brandIds?: unknown;
  expiresInDays?: unknown;
  accessExpiresAt?: unknown;
}) {
  if (!accountantInvitationsEnabled()) throw new BusinessRuleError(INVITATIONS_DISABLED, 403);
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BusinessRuleError("Enter a valid email address.");
  const legalEntityIds = ids(input.legalEntityIds);
  const brandIds = ids(input.brandIds);
  if (legalEntityIds.length === 0 && brandIds.length === 0) {
    throw new BusinessRuleError("Select at least one legal entity or brand for the accountant.");
  }
  const days = Number(input.expiresInDays ?? 7);
  if (!Number.isFinite(days) || days < 1 || days > 30) throw new BusinessRuleError("Invitation expiry must be between 1 and 30 days.");

  const existing = await prisma.accountantAccess.findUnique({ where: { email } });
  if (existing?.isActive && !existing.revokedAt) {
    throw new BusinessRuleError("An active accountant account already uses this email. Update its access instead.");
  }

  const token = randomBytes(32).toString("base64url");
  const invitation = await prisma.accountantInvitation.create({
    data: {
      email,
      tokenHash: hashToken(token),
      legalEntityIds,
      brandIds,
      expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
    },
  });
  await prisma.accountantAuditLog.create({
    data: {
      actorType: "owner",
      actorOwner: true,
      action: "accountant.invitation.create",
      entityType: "AccountantInvitation",
      entityId: invitation.id,
      metadata: { email, legalEntityIds, brandIds },
    },
  });
  return { invitation, token };
}

export async function getInvitationByToken(token: string) {
  if (!token || token.length > 200) return null;
  const invitation = await prisma.accountantInvitation.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!invitation) return null;
  return invitation;
}

export async function acceptAccountantInvitation(token: string, password: string) {
  if (!accountantInvitationsEnabled()) throw new BusinessRuleError(INVITATIONS_DISABLED, 403);
  const invitation = await getInvitationByToken(token);
  if (!invitation) throw new BusinessRuleError("This invitation link is not valid.", 404);
  if (invitation.revokedAt) throw new BusinessRuleError("This invitation was revoked.", 403);
  if (invitation.acceptedAt) throw new BusinessRuleError("This invitation has already been used.", 403);
  if (invitation.expiresAt.getTime() < Date.now()) throw new BusinessRuleError("This invitation has expired.", 403);
  if (typeof password !== "string" || password.length < 12) {
    throw new BusinessRuleError("Choose a password with at least 12 characters.");
  }
  const passwordHash = await hashAccountantPassword(password);
  const legalEntityIds = ids(invitation.legalEntityIds);
  const brandIds = ids(invitation.brandIds);

  return prisma.$transaction(async (tx) => {
    const claimed = await tx.accountantInvitation.updateMany({
      where: { id: invitation.id, acceptedAt: null, revokedAt: null },
      data: { acceptedAt: new Date() },
    });
    if (claimed.count !== 1) throw new BusinessRuleError("This invitation has already been used.", 403);

    const existing = await tx.accountantAccess.findUnique({ where: { email: invitation.email } });
    const access = existing
      ? await tx.accountantAccess.update({
          where: { id: existing.id },
          data: {
            passwordHash,
            isActive: true,
            revokedAt: null,
            sessionVersion: { increment: 1 },
            permissions: { upsert: { create: READ_ONLY_PERMISSIONS, update: READ_ONLY_PERMISSIONS } },
          },
        })
      : await tx.accountantAccess.create({
          data: {
            email: invitation.email,
            passwordHash,
            isActive: true,
            permissions: { create: READ_ONLY_PERMISSIONS },
          },
        });

    await tx.accountantEntityGrant.deleteMany({ where: { accountantAccessId: access.id } });
    const grants: Prisma.AccountantEntityGrantCreateManyInput[] = [
      ...legalEntityIds.map((legalEntityId) => ({ accountantAccessId: access.id, legalEntityId })),
      ...brandIds.map((brandId) => ({ accountantAccessId: access.id, brandId })),
    ];
    if (grants.length) await tx.accountantEntityGrant.createMany({ data: grants });
    await tx.accountantInvitation.update({ where: { id: invitation.id }, data: { accountantAccessId: access.id } });
    await tx.accountantAuditLog.create({
      data: {
        actorType: "accountant",
        actorAccountantId: access.id,
        action: "accountant.invitation.accept",
        entityType: "AccountantInvitation",
        entityId: invitation.id,
      },
    });
    return access;
  });
}

export async function revokeAccountantAccess(accountantAccessId: string) {
  const row = await prisma.accountantAccess.update({
    where: { id: accountantAccessId },
    data: { isActive: false, revokedAt: new Date(), sessionVersion: { increment: 1 } },
  });
  await revokeAccountantSessionRows(accountantAccessId);
  await prisma.accountantInvitation.updateMany({
    where: { email: row.email, acceptedAt: null, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  await prisma.accountantAuditLog.create({
    data: {
      actorType: "owner",
      actorOwner: true,
      action: "accountant.access.revoke",
      entityType: "AccountantAccess",
      entityId: accountantAccessId,
    },
  });
  return row;
}

/** End all current sessions without disabling the account. */
export async function revokeAccountantSessions(accountantAccessId: string) {
  await prisma.accountantAccess.update({
    where: { id: accountantAccessId },
    data: { sessionVersion: { increment: 1 } },
  });
  await revokeAccountantSessionRows(accountantAccessId);
}

export async function createAccountantRequest(input: Record<string, unknown>, actor: { type: "owner" | "accountant"; accountantId: string | null }) {
  const requestType = String(input.requestType ?? "");
  if (!(REQUEST_TYPES as string[]).includes(requestType)) throw new BusinessRuleError("Choose a request type.");
  const title = typeof input.title === "string" ? input.title.trim().slice(0, 200) : "";
  const requestedInformation = typeof input.requestedInformation === "string" ? input.requestedInformation.trim().slice(0, 4000) : "";
  if (!title || !requestedInformation) throw new BusinessRuleError("Title and requested information are required.");
  const priority = ["LOW", "NORMAL", "HIGH"].includes(String(input.priority)) ? String(input.priority) : "NORMAL";
  const dueRaw = typeof input.dueDate === "string" ? input.dueDate.trim() : "";
  const dueDate = dueRaw ? new Date(`${dueRaw}T00:00:00.000Z`) : null;
  if (dueDate && Number.isNaN(dueDate.getTime())) throw new BusinessRuleError("Due date is invalid.");
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : null);

  return prisma.$transaction(async (tx) => {
    const request = await tx.accountantRequest.create({
      data: {
        requestType: requestType as AccountantRequestType,
        title,
        requestedInformation,
        priority,
        assignedOwner: str(input.assignedOwner),
        dueDate,
        legalEntityId: str(input.legalEntityId),
        brandId: str(input.brandId),
        relatedRecordType: str(input.relatedRecordType),
        relatedRecordId: str(input.relatedRecordId),
        accountantAccessId: actor.accountantId,
        status: "OPEN",
      },
    });
    await tx.accountantRequestMessage.create({
      data: {
        requestId: request.id,
        authorType: actor.type,
        accountantAccessId: actor.accountantId,
        body: requestedInformation,
        statusChange: "OPEN",
      },
    });
    return request;
  });
}

export async function addRequestMessage(
  requestId: string,
  body: string,
  actor: { type: "owner" | "accountant"; accountantId: string | null },
  nextStatus?: string | null,
  resolution?: string | null
) {
  const request = await prisma.accountantRequest.findUnique({ where: { id: requestId } });
  if (!request) throw new BusinessRuleError("Request not found.", 404);
  const text = body.trim().slice(0, 4000);
  let status: AccountantRequestStatus | undefined;
  if (nextStatus && (REQUEST_STATUSES as string[]).includes(nextStatus)) status = nextStatus as AccountantRequestStatus;
  if (!text && !status) throw new BusinessRuleError("Write a message or change the status.");
  if (status === "RESOLVED" && actor.type !== "owner") {
    throw new BusinessRuleError("Only the owner can mark a request resolved.", 403);
  }
  return prisma.$transaction(async (tx) => {
    if (text || status) {
      await tx.accountantRequestMessage.create({
        data: {
          requestId,
          authorType: actor.type,
          accountantAccessId: actor.accountantId,
          body: text || `Status changed to ${status}`,
          statusChange: status ?? null,
        },
      });
    }
    if (status) {
      await tx.accountantRequest.update({
        where: { id: requestId },
        data: {
          status,
          resolution: status === "RESOLVED" ? (resolution?.trim().slice(0, 4000) || text || request.resolution) : request.resolution,
          resolvedAt: status === "RESOLVED" ? new Date() : status === "OPEN" || status === "IN_PROGRESS" ? null : request.resolvedAt,
        },
      });
    }
  });
}
