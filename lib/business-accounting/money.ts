import { Prisma } from "@prisma/client";

export type Money = Prisma.Decimal;

export const ZERO = new Prisma.Decimal(0);

export function decimal(value: Prisma.Decimal | string | number): Prisma.Decimal {
  return value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);
}

export function sumMoney(values: Array<Prisma.Decimal | string | number>): Prisma.Decimal {
  return values.reduce<Prisma.Decimal>((acc, v) => acc.plus(decimal(v)), ZERO);
}

/**
 * Parse a monetary amount from user or CSV input.
 * Accepts "$1,234.56", "(12.00)" for negatives, and plain numbers.
 * Rejects more than two decimal places and non-numeric input.
 */
export function parseAmount(input: unknown, options: { allowNegative?: boolean } = {}): Prisma.Decimal {
  if (input instanceof Prisma.Decimal) {
    return checkScale(input, options);
  }
  if (typeof input === "number") {
    if (!Number.isFinite(input)) throw new Error("Amount is not a valid number.");
    return checkScale(new Prisma.Decimal(input.toString()), options);
  }
  if (typeof input !== "string") throw new Error("Amount is required.");
  let raw = input.trim();
  if (!raw) throw new Error("Amount is required.");
  let negative = false;
  if (/^\(.*\)$/.test(raw)) {
    negative = true;
    raw = raw.slice(1, -1).trim();
  }
  raw = raw.replace(/[$€£\s,]/g, "");
  if (raw.startsWith("-")) {
    negative = true;
    raw = raw.slice(1);
  } else if (raw.startsWith("+")) {
    raw = raw.slice(1);
  }
  if (!/^\d+(\.\d{1,2})?$/.test(raw) && !/^\.\d{1,2}$/.test(raw)) {
    throw new Error("Amount must be a number with at most two decimal places.");
  }
  let value = new Prisma.Decimal(raw);
  if (negative) value = value.negated();
  return checkScale(value, options);
}

function checkScale(value: Prisma.Decimal, options: { allowNegative?: boolean }): Prisma.Decimal {
  if (value.decimalPlaces() > 2) {
    throw new Error("Amount must have at most two decimal places.");
  }
  if (value.abs().greaterThan(new Prisma.Decimal("999999999999.99"))) {
    throw new Error("Amount is too large.");
  }
  if (!options.allowNegative && value.isNegative()) {
    throw new Error("Amount cannot be negative.");
  }
  return value;
}

export function formatMoney(value: Prisma.Decimal | string | number | null | undefined, currency = "USD"): string {
  if (value === null || value === undefined) return "—";
  const d = decimal(value);
  const negative = d.isNegative();
  const [whole, frac = "00"] = d.abs().toFixed(2).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const symbol = currency === "USD" ? "$" : `${currency} `;
  return `${negative ? "-" : ""}${symbol}${grouped}.${frac}`;
}

/** Parse dates strictly. Accepts YYYY-MM-DD and MM/DD/YYYY. */
export function parseStrictDate(input: unknown): Date {
  if (input instanceof Date && !Number.isNaN(input.getTime())) return input;
  if (typeof input !== "string" || !input.trim()) throw new Error("Date is required.");
  const raw = input.trim();
  let y: number, m: number, d: number;
  let match = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/);
  if (match) {
    y = Number(match[1]);
    m = Number(match[2]);
    d = Number(match[3]);
  } else {
    match = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!match) throw new Error("Date must use YYYY-MM-DD or MM/DD/YYYY.");
    m = Number(match[1]);
    d = Number(match[2]);
    y = Number(match[3]);
  }
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900 || y > 2200) throw new Error("Date is out of range.");
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    throw new Error("Date is not a valid calendar date.");
  }
  return date;
}

export function isoDate(value: Date | null | undefined): string {
  if (!value) return "";
  return value.toISOString().slice(0, 10);
}

/** Mask an identifier, keeping only its last four characters. */
export function maskIdentifier(input: string | null | undefined): string | null {
  if (!input) return null;
  const compact = input.replace(/[\s-]/g, "");
  if (!compact) return null;
  if (compact.includes("*") || compact.includes("•")) return input.trim().slice(0, 40);
  const tail = compact.slice(-4);
  return `••••${tail}`;
}
