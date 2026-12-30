/**
 * Development demonstration classification.
 * Prefer authoritative markers over company-name heuristics.
 */

export function isSyntheticLeadEmail(email: string | null | undefined) {
  if (!email) return false;
  const e = email.toLowerCase();
  return (
    e.includes("@example-architecture.test") ||
    e.includes("@example.com") && e.includes("+d") ||
    e.endsWith(".test")
  );
}

export function isSyntheticIdempotencyKey(key: string | null | undefined) {
  if (!key) return false;
  return key.startsWith("so-001-") || key.includes("day09") || key.includes("day10");
}

export function isTestInvoice(row: {
  notes?: string | null;
  paymentInstructions?: string | null;
}) {
  const blob = `${row.notes ?? ""}\n${row.paymentInstructions ?? ""}`;
  return /TEST\s*[—\-]\s*NOT PAYABLE/i.test(blob) || /\bTEST\b/.test(blob);
}

export const DEV_BANNER = {
  environment: "studio-os-dev" as const,
  demonstrationData: true as const,
  label:
    "Development demonstration data — not production Bright Line customer reporting",
};
