import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { generatePackageAction } from "@/lib/business-accounting/actions";
import type { AccountantScope } from "@/lib/business-accounting/access";
import { DOCUMENT_CATEGORY_LABELS } from "@/lib/business-accounting/constants";
import { DOCUMENT_CATEGORIES } from "@/lib/business-accounting/documents";
import type { PackageManifest } from "@/lib/business-accounting/export-package";
import { buttonClass, Card, Field, inputClass, Select, Table, Td } from "./ui";
import { loadScopeOptions } from "./selectors";

export async function ExportPackageForm({
  returnTo,
  scope,
  downloadBase,
  packageId,
}: {
  returnTo: string;
  scope: AccountantScope;
  downloadBase: string;
  packageId?: string;
}) {
  const options = await loadScopeOptions();
  const entities = scope.unrestricted ? options.entities : options.entities.filter((e) => scope.entityIds.includes(e.value));
  const brands =
    scope.unrestricted || scope.brandIds.length === 0 ? options.brands : options.brands.filter((b) => scope.brandIds.includes(b.value));
  const categories = DOCUMENT_CATEGORIES.filter((c) => scope.unrestricted || c !== "PERSONAL_TAX");

  const packages = await prisma.accountingExportPackage.findMany({
    where: scope.unrestricted
      ? {}
      : {
          generatedByAccountantId: scope.accountantId,
        },
    orderBy: { createdAt: "desc" },
    take: 10,
  });
  const selected = packageId ? packages.find((p) => p.id === packageId) ?? null : null;
  const manifest = selected ? (selected.manifest as unknown as PackageManifest) : null;

  return (
    <div className="space-y-6">
      <Card title="Generate accountant package">
        <form action={generatePackageAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input type="hidden" name="returnTo" value={returnTo} />
          <Field label="Legal entity">
            <Select name="legalEntityId" options={entities} placeholder={scope.unrestricted ? "All accessible entities" : "All entities in my access"} />
          </Field>
          <Field label="Business brand">
            <Select name="brandId" options={brands} placeholder="All brands" />
          </Field>
          <Field label="Tax year">
            <input name="taxYear" inputMode="numeric" pattern="\d{4}" placeholder="Optional" className={inputClass} />
          </Field>
          <Field label="Custom period start">
            <input type="date" name="periodStart" className={inputClass} />
          </Field>
          <Field label="Custom period end">
            <input type="date" name="periodEnd" className={inputClass} />
          </Field>
          <label className="flex items-center gap-2 self-end text-sm text-white/70">
            <input type="checkbox" name="includeDocuments" defaultChecked /> Include supporting documents
          </label>
          <fieldset className="sm:col-span-2 lg:col-span-3">
            <legend className="text-xs uppercase tracking-wider text-white/60">Document categories (all if none selected)</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {categories.map((c) => (
                <label key={c} className="flex items-center gap-2 text-sm text-white/70">
                  <input type="checkbox" name="categories" value={c} /> {DOCUMENT_CATEGORY_LABELS[c]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="sm:col-span-2 lg:col-span-3">
            <button className={buttonClass} type="submit">
              Generate package
            </button>
            <p className="mt-2 text-xs text-white/45">Packages are stored privately and expire after 24 hours. They are never emailed automatically.</p>
          </div>
        </form>
      </Card>

      {selected && manifest ? (
        <Card title="Export manifest">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            {selected.expiresAt > new Date() ? (
              <a href={`${downloadBase}/${selected.id}`} className={buttonClass}>
                Download ZIP
              </a>
            ) : (
              <span className="text-sm text-white/50">This download has expired.</span>
            )}
            <span className="text-xs text-white/45">Generated {new Date(manifest.generatedAt).toLocaleString()}</span>
          </div>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-white/45">Reporting period</dt>
              <dd>
                {manifest.reportingPeriod.start ?? "Beginning"} – {manifest.reportingPeriod.end ?? "Present"}
              </dd>
            </div>
            <div>
              <dt className="text-white/45">Scope</dt>
              <dd>{[manifest.scope.legalEntity, manifest.scope.brand].filter(Boolean).join(" / ") || "All accessible records"}</dd>
            </div>
          </dl>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Table headers={["Record", "Count"]}>
              {Object.entries(manifest.recordCounts).map(([k, v]) => (
                <tr key={k}>
                  <Td>{k}</Td>
                  <Td>{v}</Td>
                </tr>
              ))}
            </Table>
            <Table headers={["Total", "Amount"]}>
              {Object.entries(manifest.totals).map(([k, v]) => (
                <tr key={k}>
                  <Td>{k}</Td>
                  <Td className="tabular-nums">{v}</Td>
                </tr>
              ))}
            </Table>
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div>
              <h3 className="text-xs uppercase tracking-wider text-white/50">Included files</h3>
              <ul className="mt-1 space-y-0.5 text-xs text-white/70">
                {manifest.files.map((f) => (
                  <li key={f.name}>
                    {f.name}
                    {typeof f.records === "number" ? ` (${f.records})` : ""}
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-3">
              <div>
                <h3 className="text-xs uppercase tracking-wider text-white/50">Known missing records</h3>
                {manifest.knownMissingRecords.length ? (
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-white/70">
                    {manifest.knownMissingRecords.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-white/50">None identified.</p>
                )}
              </div>
              <div>
                <h3 className="text-xs uppercase tracking-wider text-white/50">Unresolved classification issues</h3>
                {manifest.unresolvedClassificationIssues.length ? (
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-white/70">
                    {manifest.unresolvedClassificationIssues.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-white/50">None identified.</p>
                )}
              </div>
            </div>
          </div>
          <p className="mt-4 text-xs text-white/45">{manifest.notice}</p>
        </Card>
      ) : null}

      <Card title="Recent packages">
        {packages.length === 0 ? (
          <p className="text-sm text-white/50">No packages generated.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {packages.map((p) => (
              <li key={p.id} className="flex flex-wrap justify-between gap-2">
                <Link href={`${returnTo}?package=${p.id}`} className="underline">
                  {p.fileName} · {p.createdAt.toLocaleString()}
                </Link>
                <span className="text-xs text-white/45">{p.expiresAt > new Date() ? `Available until ${p.expiresAt.toLocaleString()}` : "Expired"}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
