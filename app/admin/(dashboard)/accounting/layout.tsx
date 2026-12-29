import Link from "next/link";
import type { ReactNode } from "react";
import { ACCOUNTING_NAV } from "@/lib/business-accounting/constants";

export const dynamic = "force-dynamic";

export default function AccountingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <nav aria-label="Accounting and compliance" className="mb-8 flex flex-wrap gap-1.5 border-b border-white/10 pb-4">
        {ACCOUNTING_NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-md px-2.5 py-1.5 text-xs text-white/65 transition hover:bg-white/5 hover:text-white"
          >
            {item.label}
          </Link>
        ))}
        <span className="mx-1 self-center text-white/20">|</span>
        <Link href="/studio/finance" className="rounded-md px-2.5 py-1.5 text-xs text-white/45 hover:text-white">
          Studio finance
        </Link>
        <Link href="/accountant" className="rounded-md px-2.5 py-1.5 text-xs text-white/45 hover:text-white">
          Accountant portal
        </Link>
      </nav>
      <div className="space-y-6">{children}</div>
    </div>
  );
}
