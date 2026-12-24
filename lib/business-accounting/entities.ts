import type { FormationStatus, LegalStructure, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DEMO_BRANDS, DEFAULT_EXPENSE_CATEGORIES, FORMATION_CHECKLIST } from "./constants";
import { maskIdentifier, parseStrictDate } from "./money";

export const VERIFIED_FORMATION_STATUSES: FormationStatus[] = ["REGISTERED", "ACTIVE"];

export class BusinessRuleError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function text(value: unknown, max = 500): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

function requiredText(value: unknown, field: string, max = 200): string {
  const v = text(value, max);
  if (!v) throw new BusinessRuleError(`${field} is required.`);
  return v;
}

const LEGAL_STRUCTURES: LegalStructure[] = [
  "UNDECIDED",
  "PRE_FORMATION",
  "SOLE_PROPRIETORSHIP",
  "SINGLE_MEMBER_LLC",
  "MULTI_MEMBER_LLC",
  "CORPORATION",
  "PARTNERSHIP",
];

const FORMATION_STATUSES: FormationStatus[] = [
  "PROPOSED",
  "PREPARING",
  "SUBMITTED",
  "REGISTERED",
  "ACTIVE",
  "SUSPENDED",
  "DISSOLVED",
];

export function parseLegalStructure(value: unknown): LegalStructure {
  if (typeof value === "string" && (LEGAL_STRUCTURES as string[]).includes(value)) return value as LegalStructure;
  return "UNDECIDED";
}

export function parseFormationStatus(value: unknown): FormationStatus {
  if (typeof value === "string" && (FORMATION_STATUSES as string[]).includes(value)) return value as FormationStatus;
  throw new BusinessRuleError("Unknown formation status.");
}

async function recordChanges(
  tx: Prisma.TransactionClient,
  legalEntityId: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>
) {
  const rows: Prisma.BusinessProfileChangeCreateManyInput[] = [];
  for (const key of Object.keys(after)) {
    const prev = before[key];
    const next = after[key];
    const prevStr = prev instanceof Date ? prev.toISOString().slice(0, 10) : prev == null ? null : String(prev);
    const nextStr = next instanceof Date ? next.toISOString().slice(0, 10) : next == null ? null : String(next);
    if (prevStr !== nextStr) {
      rows.push({ legalEntityId, field: key, previousValue: prevStr, newValue: nextStr });
    }
  }
  if (rows.length) await tx.businessProfileChange.createMany({ data: rows });
}

export async function createLegalEntity(input: {
  proposedName: unknown;
  description?: unknown;
  industry?: unknown;
  website?: unknown;
  formationJurisdiction?: unknown;
  legalStructure?: unknown;
}) {
  const proposedName = requiredText(input.proposedName, "Proposed business name");
  return prisma.$transaction(async (tx) => {
    const entity = await tx.legalEntity.create({
      data: {
        proposedName,
        description: text(input.description, 2000),
        industry: text(input.industry),
        website: text(input.website),
        formationJurisdiction: text(input.formationJurisdiction) ?? null,
        legalStructure: parseLegalStructure(input.legalStructure),
        formationStatus: "PROPOSED",
      },
    });
    await tx.businessTaxProfile.create({ data: { legalEntityId: entity.id } });
    await tx.formationChecklistItem.createMany({
      data: FORMATION_CHECKLIST.map((item, index) => ({
        legalEntityId: entity.id,
        key: item.key,
        label: item.label,
        jurisdiction: entity.formationJurisdiction,
        applicability: "AWAITING_PROFESSIONAL_REVIEW" as const,
        sortOrder: index,
      })),
    });
    await tx.businessProfileChange.create({
      data: { legalEntityId: entity.id, field: "created", newValue: proposedName },
    });
    return entity;
  });
}

export async function updateLegalEntity(
  id: string,
  input: Record<string, unknown>,
  options: { ownerConfirmed?: boolean } = {}
) {
  const existing = await prisma.legalEntity.findUnique({
    where: { id },
    include: { documents: { where: { storageStatus: "AVAILABLE", category: { in: ["CORPORATE_RECORDS", "GOVERNMENT_REGISTRATIONS"] } }, select: { id: true } } },
  });
  if (!existing) throw new BusinessRuleError("Business entity not found.", 404);

  const data: Prisma.LegalEntityUpdateInput = {};
  if ("proposedName" in input) data.proposedName = requiredText(input.proposedName, "Proposed business name");
  if ("verifiedLegalName" in input) data.verifiedLegalName = text(input.verifiedLegalName);
  if ("description" in input) data.description = text(input.description, 2000);
  if ("industry" in input) data.industry = text(input.industry);
  if ("website" in input) data.website = text(input.website);
  if ("formationJurisdiction" in input) data.formationJurisdiction = text(input.formationJurisdiction);
  if ("legalStructure" in input) data.legalStructure = parseLegalStructure(input.legalStructure);
  if ("registrationIdentifier" in input) data.registrationIdentifier = text(input.registrationIdentifier, 100);
  if ("ein" in input) data.maskedEin = maskIdentifier(text(input.ein, 40));
  if ("contactEmail" in input) data.contactEmail = text(input.contactEmail);
  if ("contactPhone" in input) data.contactPhone = text(input.contactPhone);
  if ("formationDate" in input) {
    const raw = text(input.formationDate);
    data.formationDate = raw ? parseStrictDate(raw) : null;
  }
  if ("fiscalYearStartMonth" in input) {
    const month = Number(input.fiscalYearStartMonth);
    if (!Number.isInteger(month) || month < 1 || month > 12) throw new BusinessRuleError("Fiscal year start month must be 1–12.");
    data.fiscalYearStartMonth = month;
  }

  if ("formationStatus" in input) {
    const status = parseFormationStatus(input.formationStatus);
    if (VERIFIED_FORMATION_STATUSES.includes(status)) {
      const hasEvidence = existing.documents.length > 0;
      const hasName = Boolean((data.verifiedLegalName as string | null | undefined) ?? existing.verifiedLegalName);
      if (!hasEvidence) {
        throw new BusinessRuleError(
          "Registered or Active status requires an available formation or registration document attached to this entity."
        );
      }
      if (!options.ownerConfirmed) {
        throw new BusinessRuleError("Registered or Active status requires owner confirmation.");
      }
      if (!hasName) {
        throw new BusinessRuleError("Enter the verified legal business name before marking the entity registered.");
      }
      data.registrationVerifiedAt = new Date();
      data.registrationVerifiedBy = "owner";
    }
    data.formationStatus = status;
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.legalEntity.update({ where: { id }, data });
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    for (const key of Object.keys(data)) {
      before[key] = (existing as unknown as Record<string, unknown>)[key];
      after[key] = (updated as unknown as Record<string, unknown>)[key];
    }
    await recordChanges(tx, id, before, after);
    return updated;
  });
}

export async function createBrand(input: {
  name: unknown;
  website?: unknown;
  industry?: unknown;
  services?: unknown;
  description?: unknown;
}) {
  const name = requiredText(input.name, "Brand name");
  const slugBase = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "brand";
  let slug = slugBase;
  let n = 2;
  while (await prisma.businessBrand.findUnique({ where: { slug } })) {
    slug = `${slugBase}-${n++}`;
  }
  return prisma.businessBrand.create({
    data: {
      name,
      slug,
      website: text(input.website),
      industry: text(input.industry),
      services: text(input.services, 2000),
      description: text(input.description, 2000),
    },
  });
}

export async function assignBrandToEntity(brandId: string, legalEntityId: string, note?: string | null) {
  const [brand, entity] = await Promise.all([
    prisma.businessBrand.findUnique({ where: { id: brandId } }),
    prisma.legalEntity.findUnique({ where: { id: legalEntityId } }),
  ]);
  if (!brand || !entity) throw new BusinessRuleError("Brand or business entity not found.", 404);
  const current = await prisma.businessBrandAssignment.findFirst({
    where: { brandId, legalEntityId, effectiveTo: null },
  });
  if (current) return current;
  const assignment = await prisma.businessBrandAssignment.create({
    data: { brandId, legalEntityId, note: note ?? null },
  });
  await prisma.businessProfileChange.create({
    data: { legalEntityId, brandId, field: "brandAssignment", newValue: brand.name },
  });
  return assignment;
}

export async function endBrandAssignment(assignmentId: string) {
  const assignment = await prisma.businessBrandAssignment.update({
    where: { id: assignmentId },
    data: { effectiveTo: new Date() },
    include: { brand: true },
  });
  await prisma.businessProfileChange.create({
    data: {
      legalEntityId: assignment.legalEntityId,
      brandId: assignment.brandId,
      field: "brandAssignmentEnded",
      previousValue: assignment.brand.name,
    },
  });
  return assignment;
}

/** Idempotently create demonstration brand profiles and default expense categories. */
export async function seedDemonstrationData() {
  const brands = [];
  for (const brand of DEMO_BRANDS) {
    brands.push(
      await prisma.businessBrand.upsert({
        where: { slug: brand.slug },
        update: {},
        create: { ...brand, isDemonstration: true },
      })
    );
  }
  for (const [index, name] of DEFAULT_EXPENSE_CATEGORIES.entries()) {
    await prisma.expenseCategory.upsert({
      where: { name },
      update: {},
      create: {
        name,
        sortOrder: index,
        description: "Bookkeeping label. It is not a tax deduction determination.",
      },
    });
  }
  return brands;
}
