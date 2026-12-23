import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { confirmImportAction, previewImportAction } from "@/lib/business-accounting/actions";
import { loadScopeOptions } from "@/components/business-accounting/selectors";
import { buttonClass, Card, EmptyState, Field, Flash, PageHeader, Select, StatusBadge, Table, Td } from "@/components/business-accounting/ui";
import { labelize } from "@/lib/business-accounting/constants";
import { formatMoney, isoDate } from "@/lib/business-accounting/money";
import type { ColumnMapping } from "@/lib/business-accounting/imports";
import { scanCleared } from "@/lib/business-accounting/file-access";

export const dynamic = "force-dynamic";
export const metadata = { title: "Import · Accounting · Admin", robots: { index: false, follow: false } };

export default async function ImportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const [batch, options] = await Promise.all([
    prisma.transactionImportBatch.findUnique({
      where: { id },
      include: { rows: { orderBy: { rowNumber: "asc" } }, financialAccount: true },
    }),
    loadScopeOptions(),
  ]);
  if (!batch) notFound();
  const headers = Array.isArray(batch.headers) ? (batch.headers as string[]) : [];
  const mapping = (batch.columnMapping ?? {}) as Partial<ColumnMapping>;
  const headerOptions = headers.map((h) => ({ value: h, label: h }));
  const isCsv = headers.length > 0;
  const sourceCleared = scanCleared({ scanStatus: batch.scanStatus, scannedSha256: batch.scannedSha256, sha256: batch.fileHash });
  const validRows = batch.rows.filter((r) => !r.validationError && !r.isDuplicate && r.normalizedDate).length;

  return (
    <>
      <PageHeader
        title={`Import: ${batch.fileName}`}
        description={`Source: ${labelize(batch.sourceType)}. Account: ${batch.financialAccount?.nickname ?? "none"}. Ownership context: ${labelize(batch.ownershipContext)}. The original file is stored privately.`}
        actions={
          <>
            {sourceCleared ? (
              <a href={`/api/admin/accounting/imports/${batch.id}/source`} className="rounded-lg border border-white/20 px-3 py-2 text-sm text-white/80 hover:bg-white/5">
                Download source file
              </a>
            ) : (
              <span className="rounded-lg border border-white/10 px-3 py-2 text-sm text-white/50">Source file held in quarantine until a malware scan clears it</span>
            )}
            <Link href="/admin/accounting/transactions" className="rounded-lg border border-white/20 px-3 py-2 text-sm text-white/80 hover:bg-white/5">
              Back to transactions
            </Link>
          </>
        }
      />
      <Flash searchParams={sp} />
      <div className="flex flex-wrap gap-3 text-sm text-white/70">
        <StatusBadge value={batch.status} />
        <span>{batch.rowCount} rows</span>
        <span>{batch.invalidCount} invalid</span>
        <span>{batch.duplicateCount} duplicates</span>
        <span>{batch.importedCount} imported</span>
      </div>

      {!isCsv ? (
        <EmptyState title="This file is stored for reference">
          Statement files that are not CSV are kept as source documents. Enter their transactions manually or upload a CSV export from the institution.
        </EmptyState>
      ) : (
        <>
          {batch.status !== "CONFIRMED" ? (
            <Card title="1. Map columns">
              <form action={previewImportAction} className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <input type="hidden" name="batchId" value={batch.id} />
                <Field label="Date">
                  <Select name="map_date" options={headerOptions} defaultValue={mapping.date} required placeholder="Choose" />
                </Field>
                <Field label="Description">
                  <Select name="map_description" options={headerOptions} defaultValue={mapping.description} placeholder="None" />
                </Field>
                <Field label="Amount">
                  <Select name="map_amount" options={headerOptions} defaultValue={mapping.amount} placeholder="None" />
                </Field>
                <Field label="Debit">
                  <Select name="map_debit" options={headerOptions} defaultValue={mapping.debit} placeholder="None" />
                </Field>
                <Field label="Credit">
                  <Select name="map_credit" options={headerOptions} defaultValue={mapping.credit} placeholder="None" />
                </Field>
                <Field label="Type">
                  <Select name="map_type" options={headerOptions} defaultValue={mapping.type} placeholder="Infer from sign" />
                </Field>
                <button className={buttonClass} type="submit">
                  Preview normalized records
                </button>
              </form>
            </Card>
          ) : null}

          <Card title="2. Review rows">
            {batch.status === "UPLOADED" ? (
              <EmptyState title="Map the columns to preview rows" />
            ) : (
              <Table headers={["Row", "Date", "Description", "Amount", "Duplicate", "Validation", "Missing information"]}>
                {batch.rows.map((r) => (
                  <tr key={r.id} className={r.validationError ? "bg-red-500/5" : r.isDuplicate ? "bg-amber-500/5" : ""}>
                    <Td>{r.rowNumber}</Td>
                    <Td>{isoDate(r.normalizedDate) || "—"}</Td>
                    <Td>{r.description ?? "—"}</Td>
                    <Td className="text-right tabular-nums">{r.normalizedAmount ? formatMoney(r.normalizedAmount) : "—"}</Td>
                    <Td>{r.isDuplicate ? <StatusBadge value="DUPLICATE" tone="warn" /> : "—"}</Td>
                    <Td>{r.validationError ? <span className="text-red-200">{r.validationError}</span> : r.importedTransactionId ? "Imported" : "Valid"}</Td>
                    <Td className="text-xs text-white/55">{r.missingInfo ?? "—"}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>

          {batch.status === "PREVIEWED" ? (
            <Card title="3. Confirm import">
              <form action={confirmImportAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <input type="hidden" name="batchId" value={batch.id} />
                <Field label="Assign business brand">
                  <Select name="brandId" options={options.brands} defaultValue={batch.brandId} placeholder="Unassigned" />
                </Field>
                <Field label="Ownership context">
                  <Select
                    name="ownershipContext"
                    defaultValue={batch.ownershipContext}
                    options={["PRE_FORMATION", "PERSONAL_HISTORICAL", "UNASSIGNED", "ENTITY"].map((v) => ({ value: v, label: labelize(v) }))}
                  />
                </Field>
                <Field label="Legal entity" hint="Used only when ownership context is Entity.">
                  <Select name="legalEntityId" options={options.entities} defaultValue={batch.legalEntityId} placeholder="None" />
                </Field>
                <label className="flex items-center gap-2 self-end text-sm text-white/70">
                  <input type="checkbox" name="flagClassification" defaultChecked /> Flag legal entity and tax classification questions
                </label>
                <div className="sm:col-span-2 lg:col-span-4">
                  <p className="mb-2 text-xs text-white/50">
                    {validRows} valid rows will be imported. Duplicate and invalid rows are skipped. Original dates are preserved.
                  </p>
                  <button className={buttonClass} type="submit">
                    Confirm import
                  </button>
                </div>
              </form>
            </Card>
          ) : null}
        </>
      )}
    </>
  );
}
