import { createHash } from "node:crypto";
import { Prisma, type AccountingTransactionType, type OwnershipContext } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseCsv } from "./csv";
import { BusinessRuleError } from "./entities";
import { parseAmount, parseStrictDate } from "./money";
import { buildBusinessDocumentKey, putPrivateObject, sha256 } from "./storage";
import { parseOwnershipContext, parseTransactionType, TRANSACTION_TYPES } from "./transactions";

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 5000;

export type ColumnMapping = {
  date: string;
  description?: string;
  amount?: string;
  debit?: string;
  credit?: string;
  type?: string;
};

function text(value: unknown, max = 500): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t ? t.slice(0, max) : null;
}

export function guessMapping(headers: string[]): ColumnMapping {
  const find = (...names: string[]) =>
    headers.find((h) => names.some((n) => h.trim().toLowerCase() === n)) ??
    headers.find((h) => names.some((n) => h.trim().toLowerCase().includes(n))) ??
    "";
  return {
    date: find("date", "transaction date", "posted"),
    description: find("description", "memo", "payee", "details", "name"),
    amount: find("amount"),
    debit: find("debit", "withdrawal"),
    credit: find("credit", "deposit"),
    type: find("type"),
  };
}

export function rowFingerprint(input: {
  accountId: string | null;
  date: Date;
  amount: Prisma.Decimal;
  description: string;
  occurrence: number;
}): string {
  return createHash("sha256")
    .update(
      [
        input.accountId ?? "no-account",
        input.date.toISOString().slice(0, 10),
        input.amount.toFixed(2),
        input.description.trim().toLowerCase().replace(/\s+/g, " "),
        String(input.occurrence),
      ].join("|")
    )
    .digest("hex");
}

export type NormalizedRow = {
  rowNumber: number;
  raw: Record<string, string>;
  date: Date | null;
  amount: Prisma.Decimal | null;
  description: string | null;
  type: AccountingTransactionType | null;
  fingerprint: string | null;
  error: string | null;
  missing: string[];
};

export function normalizeRows(
  table: string[][],
  mapping: ColumnMapping,
  accountId: string | null
): NormalizedRow[] {
  if (table.length < 2) throw new BusinessRuleError("The CSV file has no data rows.");
  const headers = table[0].map((h) => h.trim());
  if (!mapping.date || !headers.includes(mapping.date)) throw new BusinessRuleError("Map the date column.");
  if (!mapping.amount && !(mapping.debit || mapping.credit)) {
    throw new BusinessRuleError("Map an amount column, or debit and credit columns.");
  }
  for (const col of [mapping.amount, mapping.debit, mapping.credit, mapping.description, mapping.type]) {
    if (col && !headers.includes(col)) throw new BusinessRuleError(`Column "${col}" is not in the file.`);
  }
  const idx = (name?: string) => (name ? headers.indexOf(name) : -1);
  const occurrences = new Map<string, number>();

  return table.slice(1).map((cells, i) => {
    const raw: Record<string, string> = {};
    headers.forEach((h, j) => {
      raw[h] = (cells[j] ?? "").trim();
    });
    const errors: string[] = [];
    const missing: string[] = [];
    let date: Date | null = null;
    let amount: Prisma.Decimal | null = null;
    let type: AccountingTransactionType | null = null;

    try {
      date = parseStrictDate(cells[idx(mapping.date)]);
    } catch (e) {
      errors.push(e instanceof Error ? e.message : "Invalid date.");
    }

    try {
      if (mapping.amount && idx(mapping.amount) >= 0 && (cells[idx(mapping.amount)] ?? "").trim()) {
        amount = parseAmount(cells[idx(mapping.amount)], { allowNegative: true });
      } else {
        const debitRaw = mapping.debit ? (cells[idx(mapping.debit)] ?? "").trim() : "";
        const creditRaw = mapping.credit ? (cells[idx(mapping.credit)] ?? "").trim() : "";
        if (debitRaw) amount = parseAmount(debitRaw).abs().negated();
        else if (creditRaw) amount = parseAmount(creditRaw).abs();
        else errors.push("Amount is missing.");
      }
      if (amount && amount.isZero()) errors.push("Amount is zero.");
    } catch (e) {
      errors.push(e instanceof Error ? e.message : "Invalid amount.");
    }

    const description = mapping.description ? text(cells[idx(mapping.description)], 500) : null;
    if (!description) missing.push("description");

    const typeRaw = mapping.type ? (cells[idx(mapping.type)] ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_") : "";
    if (typeRaw) {
      if ((TRANSACTION_TYPES as string[]).includes(typeRaw)) type = parseTransactionType(typeRaw);
      else missing.push(`unrecognized type "${typeRaw}"`);
    }
    if (!type && amount) type = amount.isNegative() ? "EXPENSE" : "INCOME";
    if (type === "EXPENSE" || type === "INCOME") {
      if (!typeRaw) missing.push("transaction type inferred from amount sign");
    }

    let fingerprint: string | null = null;
    if (date && amount && errors.length === 0) {
      const base = `${date.toISOString().slice(0, 10)}|${amount.toFixed(2)}|${(description ?? "").toLowerCase()}`;
      const occurrence = (occurrences.get(base) ?? 0) + 1;
      occurrences.set(base, occurrence);
      fingerprint = rowFingerprint({ accountId, date, amount, description: description ?? "", occurrence });
    }

    return {
      rowNumber: i + 2,
      raw,
      date,
      amount,
      description,
      type,
      fingerprint,
      error: errors.length ? errors.join(" ") : null,
      missing,
    };
  });
}

export async function createImportBatch(input: {
  fileName: string;
  contentType: string;
  bytes: Buffer;
  sourceType: string;
  financialAccountId?: string | null;
  legalEntityId?: string | null;
  brandId?: string | null;
  ownershipContext?: string | null;
}) {
  if (input.bytes.length === 0) throw new BusinessRuleError("The file is empty.");
  if (input.bytes.length > MAX_IMPORT_BYTES) throw new BusinessRuleError("Import files must be 5 MB or smaller.");
  const sourceType = text(input.sourceType, 40) ?? "CSV";
  const isCsv = /\.csv$/i.test(input.fileName) || sourceType === "CSV";
  const accountId = text(input.financialAccountId, 64);
  if (accountId) {
    const account = await prisma.financialAccount.findUnique({ where: { id: accountId } });
    if (!account) throw new BusinessRuleError("Financial account not found.");
  }
  const ownershipContext: OwnershipContext = parseOwnershipContext(input.ownershipContext, "PRE_FORMATION");
  const legalEntityId = ownershipContext === "ENTITY" ? text(input.legalEntityId, 64) : null;
  if (ownershipContext === "ENTITY" && !legalEntityId) {
    throw new BusinessRuleError("Choose the legal entity for transactions owned by an entity.");
  }

  const storageKey = buildBusinessDocumentKey(input.fileName, "imports");
  await putPrivateObject(storageKey, input.bytes, input.contentType || "application/octet-stream");

  let headers: string[] = [];
  let rowCount = 0;
  if (isCsv) {
    const table = parseCsv(input.bytes.toString("utf8"));
    headers = (table[0] ?? []).map((h) => h.trim());
    rowCount = Math.max(table.length - 1, 0);
    if (rowCount > MAX_IMPORT_ROWS) throw new BusinessRuleError(`Import files are limited to ${MAX_IMPORT_ROWS} rows.`);
  }

  const batch = await prisma.transactionImportBatch.create({
    data: {
      fileName: input.fileName.slice(0, 200),
      sourceType,
      storageKey,
      financialAccountId: accountId,
      legalEntityId,
      brandId: text(input.brandId, 64),
      ownershipContext,
      status: "UPLOADED",
      headers,
      columnMapping: isCsv ? guessMapping(headers) : undefined,
      rowCount,
      fileHash: sha256(input.bytes),
    },
  });

  if (isCsv) {
    await prisma.transactionImportRow.createMany({
      data: (parseCsv(input.bytes.toString("utf8")).slice(1)).map((cells, i) => {
        const raw: Record<string, string> = {};
        headers.forEach((h, j) => {
          raw[h] = (cells[j] ?? "").trim();
        });
        return { batchId: batch.id, rowNumber: i + 2, raw };
      }),
    });
  }
  return batch;
}

export async function previewImport(batchId: string, mapping: ColumnMapping) {
  const batch = await prisma.transactionImportBatch.findUnique({ where: { id: batchId }, include: { rows: { orderBy: { rowNumber: "asc" } } } });
  if (!batch) throw new BusinessRuleError("Import not found.", 404);
  if (batch.status === "CONFIRMED") throw new BusinessRuleError("This import has already been confirmed.");
  if (!Array.isArray(batch.headers) || batch.headers.length === 0) {
    throw new BusinessRuleError("This source file is stored for reference. Statement files that are not CSV are recorded manually.");
  }
  const headers = batch.headers as string[];
  const table = [headers, ...batch.rows.map((r) => headers.map((h) => String((r.raw as Record<string, string>)[h] ?? "")))];
  const normalized = normalizeRows(table, mapping, batch.financialAccountId);

  const fingerprints = normalized.map((r) => r.fingerprint).filter((f): f is string => Boolean(f));
  const existing = fingerprints.length
    ? await prisma.accountingTransaction.findMany({
        where: { importFingerprint: { in: fingerprints }, financialAccountId: batch.financialAccountId },
        select: { importFingerprint: true },
      })
    : [];
  const existingSet = new Set(existing.map((e) => e.importFingerprint));

  // Possible duplicates of manually entered transactions with the same date and amount.
  const manualMatches = await prisma.accountingTransaction.findMany({
    where: {
      financialAccountId: batch.financialAccountId,
      importFingerprint: null,
      transactionDate: { in: normalized.map((r) => r.date).filter((d): d is Date => Boolean(d)) },
    },
    select: { transactionDate: true, amount: true },
  });
  const manualKeys = new Set(manualMatches.map((m) => `${m.transactionDate.toISOString().slice(0, 10)}|${m.amount.toFixed(2)}`));

  await prisma.$transaction(async (tx) => {
    for (const row of normalized) {
      const duplicate =
        Boolean(row.fingerprint && existingSet.has(row.fingerprint)) ||
        Boolean(row.date && row.amount && manualKeys.has(`${row.date.toISOString().slice(0, 10)}|${row.amount.abs().toFixed(2)}`));
      const missing = [...row.missing];
      if (duplicate && row.fingerprint && !existingSet.has(row.fingerprint)) missing.push("possible duplicate of a manual transaction");
      await tx.transactionImportRow.update({
        where: { batchId_rowNumber: { batchId, rowNumber: row.rowNumber } },
        data: {
          normalizedDate: row.date,
          normalizedAmount: row.amount,
          description: row.description,
          fingerprint: row.fingerprint,
          validationError: row.error,
          isDuplicate: duplicate,
          missingInfo: missing.length ? missing.join("; ") : null,
        },
      });
    }
    await tx.transactionImportBatch.update({
      where: { id: batchId },
      data: {
        status: "PREVIEWED",
        columnMapping: mapping as unknown as Prisma.InputJsonValue,
        duplicateCount: 0,
        invalidCount: normalized.filter((r) => r.error).length,
      },
    });
  });
  const duplicateCount = await prisma.transactionImportRow.count({ where: { batchId, isDuplicate: true } });
  await prisma.transactionImportBatch.update({ where: { id: batchId }, data: { duplicateCount } });
  return prisma.transactionImportBatch.findUniqueOrThrow({
    where: { id: batchId },
    include: { rows: { orderBy: { rowNumber: "asc" } } },
  });
}

export async function confirmImport(
  batchId: string,
  options: { brandId?: string | null; ownershipContext?: string | null; legalEntityId?: string | null; flagClassification?: boolean } = {}
) {
  const batch = await prisma.transactionImportBatch.findUnique({
    where: { id: batchId },
    include: { rows: { orderBy: { rowNumber: "asc" } } },
  });
  if (!batch) throw new BusinessRuleError("Import not found.", 404);
  if (batch.status === "CONFIRMED") {
    return { imported: 0, skippedDuplicates: batch.duplicateCount, alreadyConfirmed: true };
  }
  if (batch.status !== "PREVIEWED") throw new BusinessRuleError("Preview the import before confirming it.");

  const ownershipContext = options.ownershipContext
    ? parseOwnershipContext(options.ownershipContext, batch.ownershipContext)
    : batch.ownershipContext;
  // Historical activity is never assigned to a legal entity unless the owner explicitly chooses entity ownership.
  const legalEntityId = ownershipContext === "ENTITY" ? text(options.legalEntityId, 64) ?? batch.legalEntityId : null;
  if (ownershipContext === "ENTITY" && !legalEntityId) throw new BusinessRuleError("Choose the legal entity.");
  const brandId = text(options.brandId, 64) ?? batch.brandId;
  const mapping = (batch.columnMapping ?? {}) as ColumnMapping;

  let imported = 0;
  let skippedDuplicates = 0;
  await prisma.$transaction(async (tx) => {
    for (const row of batch.rows) {
      if (row.validationError || !row.normalizedDate || !row.normalizedAmount || !row.fingerprint) continue;
      if (row.isDuplicate) {
        skippedDuplicates += 1;
        continue;
      }
      const headers = (batch.headers ?? []) as string[];
      const typeRaw = mapping.type ? String((row.raw as Record<string, string>)[mapping.type] ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_") : "";
      void headers;
      const type: AccountingTransactionType = (TRANSACTION_TYPES as string[]).includes(typeRaw)
        ? (typeRaw as AccountingTransactionType)
        : row.normalizedAmount.isNegative()
          ? "EXPENSE"
          : "INCOME";
      const existing = await tx.accountingTransaction.findFirst({
        where: { financialAccountId: batch.financialAccountId, importFingerprint: row.fingerprint },
        select: { id: true },
      });
      if (existing) {
        skippedDuplicates += 1;
        continue;
      }
      const created = await tx.accountingTransaction.create({
        data: {
          transactionDate: row.normalizedDate,
          amount: row.normalizedAmount.abs(),
          type,
          financialAccountId: batch.financialAccountId,
          counterparty: row.description,
          legalEntityId,
          brandId,
          importSource: `IMPORT:${batch.sourceType}`,
          importBatchId: batch.id,
          importFingerprint: row.fingerprint,
          ownershipContext,
          provenanceNote: `Imported from ${batch.fileName}, row ${row.rowNumber}. Original date preserved.`,
          reviewStatus: row.missingInfo || options.flagClassification ? "NEEDS_REVIEW" : "UNREVIEWED",
          classificationQuestion:
            ownershipContext !== "ENTITY"
              ? "Historical record: confirm legal entity attribution and tax classification with the accountant."
              : options.flagClassification
                ? "Confirm tax classification with the accountant."
                : null,
          countsTowardTotals: true,
        },
      });
      await tx.transactionImportRow.update({ where: { id: row.id }, data: { importedTransactionId: created.id } });
      imported += 1;
    }
    await tx.transactionImportBatch.update({
      where: { id: batchId },
      data: {
        status: "CONFIRMED",
        confirmedAt: new Date(),
        importedCount: imported,
        duplicateCount: skippedDuplicates,
        brandId,
        legalEntityId,
        ownershipContext,
      },
    });
  });
  return { imported, skippedDuplicates, alreadyConfirmed: false };
}
