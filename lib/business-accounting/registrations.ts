import type { ChecklistApplicability, Prisma, RegistrationStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { BusinessRuleError } from "./entities";
import { parseAmount, parseStrictDate } from "./money";

const STATUSES: RegistrationStatus[] = [
  "PLANNED",
  "PREPARING",
  "SUBMITTED",
  "PENDING",
  "ACTIVE",
  "EXPIRED",
  "REJECTED",
  "WITHDRAWN",
];

const APPLICABILITY: ChecklistApplicability[] = ["REQUIRED", "NOT_APPLICABLE", "AWAITING_PROFESSIONAL_REVIEW"];

function text(value: unknown, max = 500): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t ? t.slice(0, max) : null;
}

function optionalDate(value: unknown): Date | null {
  const t = text(value, 40);
  return t ? parseStrictDate(t) : null;
}

function optionalUrl(value: unknown): string | null {
  const t = text(value, 500);
  if (!t) return null;
  try {
    const url = new URL(t);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
    return url.toString();
  } catch {
    throw new BusinessRuleError("Official website must be a valid http or https URL.");
  }
}

export function parseApplicability(value: unknown): ChecklistApplicability {
  if (typeof value === "string" && (APPLICABILITY as string[]).includes(value)) return value as ChecklistApplicability;
  return "AWAITING_PROFESSIONAL_REVIEW";
}

export function parseRegistrationStatus(value: unknown): RegistrationStatus {
  if (typeof value === "string" && (STATUSES as string[]).includes(value)) return value as RegistrationStatus;
  throw new BusinessRuleError("Unknown registration status.");
}

function registrationData(input: Record<string, unknown>): Prisma.BusinessRegistrationUncheckedUpdateInput {
  const data: Prisma.BusinessRegistrationUncheckedUpdateInput = {};
  if ("registrationType" in input) {
    const t = text(input.registrationType, 200);
    if (!t) throw new BusinessRuleError("Registration type is required.");
    data.registrationType = t;
  }
  if ("governmentAgency" in input) data.governmentAgency = text(input.governmentAgency);
  if ("jurisdiction" in input) {
    const j = text(input.jurisdiction, 100);
    if (!j) throw new BusinessRuleError("Jurisdiction is required.");
    data.jurisdiction = j;
  }
  if ("applicability" in input) data.applicability = parseApplicability(input.applicability);
  if ("referenceNumber" in input) data.referenceNumber = text(input.referenceNumber, 100);
  if ("filingDate" in input) data.filingDate = optionalDate(input.filingDate);
  if ("effectiveDate" in input) data.effectiveDate = optionalDate(input.effectiveDate);
  if ("expirationDate" in input) data.expirationDate = optionalDate(input.expirationDate);
  if ("renewalDeadline" in input) data.renewalDeadline = optionalDate(input.renewalDeadline);
  if ("filingCost" in input) {
    const c = text(input.filingCost, 40);
    data.filingCost = c ? parseAmount(c) : null;
  }
  if ("officialWebsite" in input) data.officialWebsite = optionalUrl(input.officialWebsite);
  if ("assignedOwner" in input) data.assignedOwner = text(input.assignedOwner);
  if ("accountantReview" in input) data.accountantReview = text(input.accountantReview, 2000);
  if ("attorneyReview" in input) data.attorneyReview = text(input.attorneyReview, 2000);
  if ("internalNotes" in input) data.internalNotes = text(input.internalNotes, 4000);
  if ("brandId" in input) data.brandId = text(input.brandId, 64);
  return data;
}

export async function createRegistration(input: Record<string, unknown>) {
  const legalEntityId = text(input.legalEntityId, 64);
  if (!legalEntityId) throw new BusinessRuleError("Select the business entity for this registration.");
  const entity = await prisma.legalEntity.findUnique({ where: { id: legalEntityId } });
  if (!entity) throw new BusinessRuleError("Business entity not found.", 404);
  const data = registrationData({ ...input, registrationType: input.registrationType ?? "", jurisdiction: input.jurisdiction ?? "" });
  const status = input.status ? parseRegistrationStatus(input.status) : "PLANNED";
  if (status === "ACTIVE") {
    throw new BusinessRuleError("Create the registration first, attach supporting evidence, then verify it.");
  }
  return prisma.$transaction(async (tx) => {
    const row = await tx.businessRegistration.create({
      data: {
        ...(data as Prisma.BusinessRegistrationUncheckedCreateInput),
        legalEntityId,
        registrationType: String(data.registrationType),
        jurisdiction: String(data.jurisdiction),
        status,
        verified: false,
      },
    });
    await tx.businessRegistrationStatusEvent.create({
      data: { registrationId: row.id, toStatus: status, note: "Registration record created" },
    });
    return row;
  });
}

export async function updateRegistration(
  id: string,
  input: Record<string, unknown>,
  options: { ownerConfirmed?: boolean; actor?: string } = {}
) {
  const existing = await prisma.businessRegistration.findUnique({
    where: { id },
    include: { documents: { where: { storageStatus: "AVAILABLE" }, select: { id: true } } },
  });
  if (!existing) throw new BusinessRuleError("Registration not found.", 404);
  const data = registrationData(input);
  let nextStatus = existing.status;
  if ("status" in input && input.status) nextStatus = parseRegistrationStatus(input.status);

  const wantsVerified = input.verified === true || input.verified === "true" || input.verified === "on";
  if (nextStatus === "ACTIVE" || wantsVerified) {
    if (existing.documents.length === 0) {
      throw new BusinessRuleError("Verification requires an available supporting document attached to this registration.");
    }
    if (!options.ownerConfirmed) {
      throw new BusinessRuleError("Verification requires owner confirmation.");
    }
    data.verified = true;
    data.verificationDate = new Date();
    data.verifiedBy = "owner";
  }
  if (input.verified === false || input.verified === "false") {
    data.verified = false;
    data.verificationDate = null;
    data.verifiedBy = null;
  }
  data.status = nextStatus;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.businessRegistration.update({ where: { id }, data });
    if (nextStatus !== existing.status || data.verified !== undefined) {
      await tx.businessRegistrationStatusEvent.create({
        data: {
          registrationId: id,
          fromStatus: existing.status,
          toStatus: nextStatus,
          note: text(input.historyNote, 1000) ?? (data.verified === true ? "Verified by owner with supporting evidence" : null),
          actor: options.actor ?? "owner",
        },
      });
    }
    return updated;
  });
}

export function isRegistrationOverdue(
  row: { renewalDeadline: Date | null; expirationDate: Date | null; status: RegistrationStatus },
  now = new Date()
): boolean {
  if (row.status === "WITHDRAWN" || row.status === "REJECTED") return false;
  const deadline = row.renewalDeadline ?? row.expirationDate;
  return Boolean(deadline && deadline.getTime() < now.getTime());
}
