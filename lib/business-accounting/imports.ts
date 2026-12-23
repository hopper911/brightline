import { createHash } from "node:crypto";
import { Prisma, type AccountingTransactionType, type OwnershipContext } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseCsv } from "./csv";
import { BusinessRuleError } from "./entities";
import { parseAmount, parseStrictDate } from "./money";
import { scanOutcome } from "./documents";
import { fileExtension, validateUpload } from "./file-validation";
import { scanForMalware } from "./malware-scan";
import { buildBusinessDocumentKey, deletePrivateObject, putPrivateObject, sha256 } from "./storage";
import { parseOwnershipContext, parseTransactionType, TRANSACTION_TYPES } from "./transactions";

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 5000;
export const MAX_IMPORT_COLUMNS = 100;
export const MAX_IMPORT_CELL_CHARS = 2000;
const IMPORT_EXTENSIONS = new Set(["csv", "txt", "pdf", "xlsx"]);
const IMPORT_TX_OPTIONS = { maxWait: 10_000, timeout: 120_000 };

function decodeUtf8(bytes: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new BusinessRuleError("CSV imports must be UTF-8 text.");
  }
}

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
  const validation = validateUpload({ fileName: input.fileName, declaredType: input.contentType, bytes: input.bytes });
  if (!validation.ok) throw new BusinessRuleError(validation.reason);
  if (!IMPORT_EXTENSIONS.has(fileExtension(validation.safeName))) {
    throw new BusinessRuleError("Import files must be CSV, TXT, PDF, or XLSX.");
  }
  const isCsv = validation.mimeType === "text/csv" || (validation.mimeType === "text/plain" && sourceType === "CSV");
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

  // All content limits are enforced before anything is written to storage.
  let headers: string[] = [];
  let dataRows: string[][] = [];
  if (isCsv) {
    const table = parseCsv(decodeUtf8(input.bytes));
    headers = (table[0] ?? []).map((h) => h.trim());
    if (headers.length === 0 || headers.every((h) => !h)) throw new BusinessRuleError("The CSV file has no header row.");
    if (headers.length > MAX_IMPORT_COLUMNS) throw new BusinessRuleError(`Import files are limited to ${MAX_IMPORT_COLUMNS} columns.`);
    dataRows = table.slice(1).filter((cells) => cells.some((c) => c.trim()));
    if (dataRows.length > MAX_IMPORT_ROWS) throw new BusinessRuleError(`Import files are limited to ${MAX_IMPORT_ROWS} rows.`);
    if (dataRows.some((cells) => cells.length > MAX_IMPORT_COLUMNS || cells.some((c) => c.length > MAX_IMPORT_CELL_CHARS))) {
      throw new BusinessRuleError("The CSV file contains rows or cells that exceed the import limits.");
    }
  }

  const fileHash = sha256(input.bytes);
  const scan = scanOutcome(await scanForMalware(input.bytes, validation.safeName));
  if (scan.scanStatus === "INFECTED") throw new BusinessRuleError(`${scan.quarantineReason} The file was not stored.`);

  const storageKey = buildBusinessDocumentKey(validation.safeName, "imports");
  await putPrivateObject(storageKey, input.bytes, validation.mimeType);
  try {
    return await prisma.$transaction(async (tx) => {
      const batch = await tx.transactionImportBatch.create({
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
          rowCount: dataRows.length,
          fileHash,
          scanStatus: scan.scanStatus,
          scannedSha256: fileHash,
          scannedAt: new Date(),
        },
      });
      if (dataRows.length) {
        await tx.transactionImportRow.createMany({
          data: dataRows.map((cells, i) => {
            const raw: Record<string, string> = {};
            headers.forEach((h, j) => {
              raw[h] = (cells[j] ?? "").trim();
            });
            return { batchId: batch.id, rowNumber: i + 2, raw };
          }),
        });
      }
      return batch;
    }, IMPORT_TX_OPTIONS);
  } catch (e) {
    await deletePrivateObject(storageKey).catch(() => undefined);
    throw e;
  }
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
    const open = await tx.transactionImportBatch.updateMany({
      where: { id: batchId, status: { in: ["UPLOADED", "PREVIEWED"] } },
      data: { status: "PREVIEWED" },
    });
    if (open.count !== 1) throw new BusinessRuleError("This import has already been confirmed.", 409);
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
  }, IMPORT_TX_OPTIONS);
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
  const batch = await prisma.transactionImportBatch.findUnique({ where: { id: batchId } });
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

  let imported = 0;
  let skippedDuplicates = 0;
  let alreadyConfirmed = false;
  await prisma.$transaction(async (tx) => {
    // Claim the batch first; a concurrent confirmation waits on this row lock and then finds it confirmed.
    const claimed = await tx.transactionImportBatch.updateMany({
      where: { id: batchId, status: "PREVIEWED" },
      data: { status: "CONFIRMED", confirmedAt: new Date() },
    });
    if (claimed.count !== 1) {
      alreadyConfirmed = true;
      return;
    }
    // Serialize confirmations per account so rows without an account cannot be imported twice concurrently.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`accounting-import:${batch.financialAccountId ?? "none"}`}))`;
    const rows = await tx.transactionImportRow.findMany({ where: { batchId }, orderBy: { rowNumber: "asc" } });
    const fresh = await tx.transactionImportBatch.findUniqueOrThrow({ where: { id: batchId }, select: { columnMapping: true } });
    const mapping = (fresh.columnMapping ?? {}) as ColumnMapping;
    for (const row of rows) {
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
  }, IMPORT_TX_OPTIONS);
  if (alreadyConfirmed) {
    const current = await prisma.transactionImportBatch.findUnique({ where: { id: batchId }, select: { duplicateCount: true } });
    return { imported: 0, skippedDuplicates: current?.duplicateCount ?? 0, alreadyConfirmed: true };
  }
  return { imported, skippedDuplicates, alreadyConfirmed: false };
}
