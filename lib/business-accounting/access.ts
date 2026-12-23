import type { Prisma } from "@prisma/client";
import type { AccountantPortalContext } from "@/lib/accountant/auth";
import { prisma } from "@/lib/prisma";

export type AccountantScope = {
  kind: "owner" | "accountant";
  accountantId: string | null;
  /** Owner sees everything. */
  unrestricted: boolean;
  entityIds: string[];
  /** Brands named by grants. */
  brandIds: string[];
  /** Legacy records without an entity or brand assignment. */
  includeUnassigned: boolean;
  hasGrants: boolean;
};

export async function loadAccountantScope(ctx: AccountantPortalContext): Promise<AccountantScope> {
  if (ctx.kind === "owner") {
    return {
      kind: "owner",
      accountantId: null,
      unrestricted: true,
      entityIds: [],
      brandIds: [],
      includeUnassigned: true,
      hasGrants: false,
    };
  }
  const grants = await prisma.accountantEntityGrant.findMany({
    where: { accountantAccessId: ctx.accountantAccess.id },
    select: { legalEntityId: true, brandId: true, includeUnassigned: true },
  });
  const entityIds = [...new Set(grants.map((g) => g.legalEntityId).filter((v): v is string => Boolean(v)))];
  const brandIds = [...new Set(grants.map((g) => g.brandId).filter((v): v is string => Boolean(v)))];
  if (grants.length === 0) {
    // Accounts created before entity grants existed keep access to legacy,
    // unassigned finance records only. Entity-assigned records stay hidden.
    return {
      kind: "accountant",
      accountantId: ctx.accountantAccess.id,
      unrestricted: false,
      entityIds: [],
      brandIds: [],
      includeUnassigned: true,
      hasGrants: false,
    };
  }
  return {
    kind: "accountant",
    accountantId: ctx.accountantAccess.id,
    unrestricted: false,
    entityIds,
    brandIds,
    includeUnassigned: grants.some((g) => g.includeUnassigned),
    hasGrants: true,
  };
}

type ScopedRecord = {
  legalEntityId?: string | null;
  businessBrandId?: string | null;
  brandId?: string | null;
};

function recordBrand(record: ScopedRecord): string | null {
  return record.businessBrandId ?? record.brandId ?? null;
}

export function scopeAllowsRecord(scope: AccountantScope, record: ScopedRecord): boolean {
  if (scope.unrestricted) return true;
  const entityId = record.legalEntityId ?? null;
  const brandId = recordBrand(record);
  const brandAllowed = !brandId || scope.brandIds.length === 0 || scope.brandIds.includes(brandId);

  if (entityId && scope.entityIds.includes(entityId) && brandAllowed) return true;
  if (brandId && scope.brandIds.includes(brandId) && (!entityId || scope.entityIds.length === 0 || scope.entityIds.includes(entityId))) {
    return true;
  }
  if (!entityId && !brandId && scope.includeUnassigned) return true;
  return false;
}

/**
 * Prisma filter for records that carry legalEntityId and a brand field.
 * `brandField` is `businessBrandId` for legacy finance tables and `brandId` for new tables.
 */
export function scopeWhere(
  scope: AccountantScope,
  brandField: "businessBrandId" | "brandId" = "brandId",
  options: { entityRequired?: boolean } = {}
): Record<string, unknown> {
  if (scope.unrestricted) return {};
  const alternatives: Record<string, unknown>[] = [];
  if (scope.entityIds.length > 0) {
    const entityClause: Record<string, unknown> = { legalEntityId: { in: scope.entityIds } };
    if (scope.brandIds.length > 0) {
      alternatives.push({
        AND: [entityClause, { OR: [{ [brandField]: null }, { [brandField]: { in: scope.brandIds } }] }],
      });
    } else {
      alternatives.push(entityClause);
    }
  }
  if (scope.brandIds.length > 0) {
    const brandClause: Record<string, unknown> = { [brandField]: { in: scope.brandIds } };
    if (scope.entityIds.length > 0) {
      alternatives.push({
        AND: [
          brandClause,
          options.entityRequired
            ? { legalEntityId: { in: scope.entityIds } }
            : { OR: [{ legalEntityId: null }, { legalEntityId: { in: scope.entityIds } }] },
        ],
      });
    } else {
      alternatives.push(brandClause);
    }
  }
  if (scope.includeUnassigned && !options.entityRequired) {
    alternatives.push({ legalEntityId: null, [brandField]: null });
  }
  if (alternatives.length === 0) return { id: { in: [] } };
  return { OR: alternatives };
}

export function scopeWherePrisma(scope: AccountantScope, brandField: "businessBrandId" | "brandId" = "brandId") {
  return scopeWhere(scope, brandField) as Prisma.AccountingTransactionWhereInput;
}

export function assertScopeAllows(scope: AccountantScope, record: ScopedRecord): void {
  if (!scopeAllowsRecord(scope, record)) {
    throw Object.assign(new Error("Forbidden: record is outside the permitted scope."), { status: 403 });
  }
}
