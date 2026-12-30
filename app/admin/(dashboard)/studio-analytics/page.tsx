import Link from "next/link";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { hasAdminAccess } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { adminCrmActor } from "@/lib/modules/crm/admin-actor";
import {
  getFullAnalyticsBundle,
  getCrmAnalyticsReport,
  getProjectAnalyticsReport,
  getAssetAnalyticsReport,
  getDeliveryAnalyticsReport,
  getFinanceAnalyticsReport,
  getAiAnalyticsReport,
  getAutomationAnalyticsReport,
  METRIC_REGISTRY,
} from "@/lib/modules/analytics";
import { AnalyticsExportButton } from "./export-button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Studio Analytics · Admin · BRIGHTLINE Photography",
  robots: { index: false, follow: false },
};

function pct(v: number | null | undefined) {
  if (v == null || Number.isNaN(v)) return "N/A";
  return `${(v * 100).toFixed(1)}%`;
}

export default async function StudioAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ preset?: string; section?: string }>;
}) {
  const isAdmin = await hasAdminAccess();
  if (!isAdmin) redirect("/admin/login");

  const sp = await searchParams;
  const preset = sp.preset ?? "last_30_days";
  const section = sp.section ?? "overview";
  const actor = adminCrmActor();
  const filters = { preset };

  let error: string | null = null;
  let report: Awaited<ReturnType<typeof getFullAnalyticsBundle>> | null = null;
  let domainJson: unknown = null;

  try {
    report = await getFullAnalyticsBundle(prisma, actor, filters);
    if (section === "crm") domainJson = await getCrmAnalyticsReport(prisma, actor, filters);
    else if (section === "projects")
      domainJson = await getProjectAnalyticsReport(prisma, actor, filters);
    else if (section === "production")
      domainJson = await getAssetAnalyticsReport(prisma, actor);
    else if (section === "delivery")
      domainJson = await getDeliveryAnalyticsReport(prisma, actor, filters);
    else if (section === "finance")
      domainJson = await getFinanceAnalyticsReport(prisma, actor, filters);
    else if (section === "ai") domainJson = await getAiAnalyticsReport(prisma, actor, filters);
    else if (section === "automation")
      domainJson = await getAutomationAnalyticsReport(prisma, actor);
  } catch (err) {
    error = err instanceof Error ? err.message : "Failed to load analytics";
  }

  const o = report?.overview;

  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <p className="text-xs uppercase tracking-[0.35em] text-white/50">Studio OS · Day 10</p>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-4xl text-white">Business intelligence</h1>
          <p className="mt-2 text-sm text-white/70">
            Authoritative Studio OS aggregates. Not a redesign of public site chrome.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <AnalyticsExportButton domain="crm" preset={preset} />
          <AnalyticsExportButton domain="projects" preset={preset} />
          <AnalyticsExportButton domain="finance" preset={preset} />
          <AnalyticsExportButton domain="automation" preset={preset} />
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100/90">
        {report?.banner.label ??
          "Development demonstration data — not production Bright Line customer reporting"}
        {report ? (
          <span className="mt-1 block text-xs text-amber-200/70">
            Calculated {report.calculatedAt} · UTC range{" "}
            {report.range.startInclusive.toISOString()} → {report.range.endExclusive.toISOString()}
          </span>
        ) : null}
      </div>

      <form className="mt-6 flex flex-wrap gap-2">
        {[
          "last_7_days",
          "last_30_days",
          "last_90_days",
          "current_month",
          "current_quarter",
          "current_year",
        ].map((p) => (
          <button
            key={p}
            name="preset"
            value={p}
            className={`btn btn-ghost ${preset === p ? "border-white/40" : ""}`}
            type="submit"
          >
            {p.replaceAll("_", " ")}
          </button>
        ))}
        <input type="hidden" name="section" value={section} />
      </form>

      <div className="mt-6 flex flex-wrap gap-3 text-xs uppercase tracking-[0.2em] text-white/50">
        {[
          "overview",
          "crm",
          "projects",
          "production",
          "delivery",
          "finance",
          "ai",
          "automation",
          "quality",
        ].map((s) => (
          <Link
            key={s}
            href={`/admin/studio-analytics?preset=${encodeURIComponent(preset)}&section=${s}`}
            className={section === s ? "text-white" : "hover:text-white/80"}
          >
            {s}
          </Link>
        ))}
      </div>

      {error ? (
        <div className="mt-8 rounded-2xl border border-red-500/40 bg-red-500/10 p-6 text-sm text-red-100">
          {error}
        </div>
      ) : null}

      {report && section === "overview" && o ? (
        <section className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ["New inquiries", o.newInquiries],
              ["Qualified open", o.qualifiedOpen],
              ["Converted (WON)", o.convertedWon],
              ["Cohort conversion", pct(o.cohortConversionRate)],
              ["Active projects", o.activeProjects],
              ["Upcoming shoots", o.upcomingShoots],
              ["Outstanding tasks", o.overdueTasks],
              ["In client review", o.awaitingClientApproval],
              ["Est. project value", `$${o.estimatedProjectValue}`],
              ["Issued TEST invoices", `$${o.issuedTestInvoices}`],
              ["Business payments", `$${o.recordedPaymentsBusiness}`],
              ["Outstanding (business)", `$${o.outstandingBusiness}`],
              ["Assets READY", `${o.assetsReady} / ${o.assetsTotal}`],
              ["Assets failed", o.assetsFailed],
              ["AI awaiting review", o.aiAwaitingReview],
              ["Automation success", pct(o.automationSuccessRate)],
            ] as Array<[string, string | number]>
          ).map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-[0.65rem] uppercase tracking-[0.25em] text-white/50">{label}</p>
              <p className="mt-2 text-2xl text-white">{value}</p>
            </div>
          ))}
        </section>
      ) : null}

      {report && section === "quality" ? (
        <Section title="Data quality">
          <div className="overflow-hidden rounded-2xl border border-white/10">
            {(report.dataQuality?.findings ?? []).map((f) => (
              <div
                key={f.ruleId}
                className="grid grid-cols-12 gap-3 border-b border-white/10 px-4 py-3 text-sm text-white/80 last:border-0"
              >
                <div className="col-span-3 font-medium">{f.ruleId}</div>
                <div className="col-span-2 uppercase tracking-[0.15em] text-white/50">
                  {f.severity}
                </div>
                <div className="col-span-5 text-white/70">{f.description}</div>
                <div className="col-span-2 text-right">{f.affectedCount}</div>
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      {report && domainJson && section !== "overview" && section !== "quality" ? (
        <Section title={section}>
          {section === "finance" ? (
            <p className="mb-4 text-sm text-white/70">
              TEST invoices are never labeled as collected revenue. Estimated project value ≠ cash
              received.
            </p>
          ) : null}
          {section === "automation" ? (
            <p className="mb-4 text-sm text-white/70">
              Operational retries stay in{" "}
              <Link href="/admin/automations" className="underline">
                Automations
              </Link>
              .
            </p>
          ) : null}
          <pre className="overflow-x-auto rounded-xl bg-black/40 p-4 text-xs text-white/70">
            {JSON.stringify(domainJson, null, 2)}
          </pre>
        </Section>
      ) : null}

      <section className="mt-12">
        <h2 className="text-lg text-white">Metric definitions</h2>
        <div className="mt-4 space-y-3">
          {METRIC_REGISTRY.map((m) => (
            <details
              key={m.id}
              className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white/80"
            >
              <summary className="cursor-pointer">
                {m.displayName} <span className="text-white/40">({m.id})</span>
              </summary>
              <p className="mt-2 text-white/60">{m.businessPurpose}</p>
              <p className="mt-1 text-xs text-white/50">Formula: {m.formula}</p>
              <p className="mt-1 text-xs text-white/50">Source: {m.source}</p>
              <p className="mt-1 text-xs text-white/50">Empty: {m.emptyBehavior}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg text-white">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}
