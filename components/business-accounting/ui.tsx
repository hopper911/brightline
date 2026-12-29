import Link from "next/link";
import type { ReactNode } from "react";
import { labelize } from "@/lib/business-accounting/constants";

export const inputClass =
  "mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-white/40";
export const buttonClass =
  "inline-flex items-center justify-center rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-sm font-medium text-white transition hover:bg-white/15 disabled:opacity-50";
export const secondaryButtonClass =
  "inline-flex items-center justify-center rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/75 transition hover:bg-white/5";

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-xs uppercase tracking-[0.25em] text-white/45">Accounting &amp; Compliance</p>
        <h1 className="mt-2 font-display text-3xl text-white">{title}</h1>
        {description ? <p className="mt-2 max-w-3xl text-sm text-white/60">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}

export function Card({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-white/10 bg-white/[0.03] p-5 ${className}`}>
      {title ? <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-white/70">{title}</h2> : null}
      {children}
    </section>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-xs text-white/60">
      <span className="uppercase tracking-wider">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-white/40">{hint}</span> : null}
    </label>
  );
}

export function Flash({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const ok = typeof searchParams.ok === "string" ? searchParams.ok : null;
  const error = typeof searchParams.error === "string" ? searchParams.error : null;
  if (!ok && !error) return null;
  return (
    <div
      role="status"
      className={`rounded-lg border px-4 py-3 text-sm ${
        error ? "border-red-400/30 bg-red-500/10 text-red-100" : "border-emerald-400/30 bg-emerald-500/10 text-emerald-100"
      }`}
    >
      {error ?? ok}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-white/15 px-5 py-8 text-center">
      <p className="text-sm font-medium text-white/80">{title}</p>
      {children ? <div className="mt-2 text-sm text-white/50">{children}</div> : null}
    </div>
  );
}

const TONES: Record<string, string> = {
  good: "border-emerald-400/30 bg-emerald-500/10 text-emerald-200",
  warn: "border-amber-400/30 bg-amber-500/10 text-amber-100",
  bad: "border-red-400/30 bg-red-500/10 text-red-200",
  neutral: "border-white/15 bg-white/5 text-white/70",
  info: "border-sky-400/30 bg-sky-500/10 text-sky-100",
};

export function StatusBadge({ value, tone }: { value: string | null | undefined; tone?: keyof typeof TONES }) {
  const v = value ?? "";
  const inferred =
    tone ??
    (["ACTIVE", "REGISTERED", "COMPLETED", "REVIEWED", "RECONCILED", "AVAILABLE", "RESOLVED", "FILED", "VERIFIED"].includes(v)
      ? "good"
      : ["OVERDUE", "REJECTED", "EXPIRED", "DISPUTED", "SUSPENDED", "DISSOLVED", "MISSING_INFORMATION"].includes(v)
        ? "bad"
        : ["PROPOSED", "PREPARING", "SUBMITTED", "PENDING", "NEEDS_REVIEW", "QUESTION", "UNRECONCILED", "QUARANTINED", "AWAITING_PROFESSIONAL_REVIEW", "OPEN", "UNVERIFIED"].includes(v)
          ? "warn"
          : "neutral");
  return (
    <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${TONES[inferred]}`}>
      {labelize(value)}
    </span>
  );
}

export function SummaryCard({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="text-xs uppercase tracking-wider text-white/45">{label}</p>
      <p className="mt-2 font-display text-2xl tabular-nums text-white">{value}</p>
      {hint ? <p className="mt-1 text-xs text-white/45">{hint}</p> : null}
    </div>
  );
}

export function Table({ headers, children }: { headers: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-white/10">
      <table className="min-w-full text-left text-sm">
        <thead className="border-b border-white/10 bg-white/[0.02] text-xs uppercase tracking-wider text-white/45">
          <tr>
            {headers.map((h) => (
              <th key={h} className="px-3 py-2.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5 text-white/80">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <td className={`px-3 py-2.5 align-top ${className}`}>{children}</td>;
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-sm text-white/75 underline decoration-white/20 underline-offset-4 hover:text-white">
      {children}
    </Link>
  );
}

export function Select({
  name,
  options,
  defaultValue,
  placeholder,
  required,
}: {
  name: string;
  options: Array<{ value: string; label: string }>;
  defaultValue?: string | null;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <select name={name} defaultValue={defaultValue ?? ""} required={required} className={inputClass}>
      {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
      {options.map((o) => (
        <option key={o.value} value={o.value} className="bg-neutral-900">
          {o.label}
        </option>
      ))}
    </select>
  );
}
