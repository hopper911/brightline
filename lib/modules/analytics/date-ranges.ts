import { validationError } from "@/lib/shared/errors/app-error";
import type { AnalyticsFilters, AnalyticsPreset, DateRangeResolved } from "./contracts";

const MAX_CUSTOM_DAYS = 366;

function startOfUtcDay(d: Date) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function addUtcDays(d: Date, days: number) {
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() + days);
  return x;
}

function startOfUtcMonth(d: Date) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

function startOfUtcQuarter(d: Date) {
  const q = Math.floor(d.getUTCMonth() / 3) * 3;
  return new Date(Date.UTC(d.getUTCFullYear(), q, 1));
}

function startOfUtcYear(d: Date) {
  return new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
}

function rolling(now: Date, days: number): Omit<DateRangeResolved, "preset"> {
  const endExclusive = startOfUtcDay(addUtcDays(now, 1));
  const startInclusive = addUtcDays(endExclusive, -days);
  const previousEndExclusive = startInclusive;
  const previousStartInclusive = addUtcDays(previousEndExclusive, -days);
  return {
    startInclusive,
    endExclusive,
    timezone: "UTC",
    previousStartInclusive,
    previousEndExclusive,
  };
}

export function resolveDateRange(
  filters: Pick<AnalyticsFilters, "preset" | "start" | "end">,
  now = new Date()
): DateRangeResolved {
  const preset = filters.preset as AnalyticsPreset;

  if (preset === "last_7_days") return { preset, ...rolling(now, 7) };
  if (preset === "last_30_days") return { preset, ...rolling(now, 30) };
  if (preset === "last_90_days") return { preset, ...rolling(now, 90) };

  if (preset === "current_month") {
    const startInclusive = startOfUtcMonth(now);
    const endExclusive = startOfUtcDay(addUtcDays(now, 1));
    const previousStartInclusive = startOfUtcMonth(addUtcDays(startInclusive, -1));
    return {
      preset,
      startInclusive,
      endExclusive,
      timezone: "UTC",
      previousStartInclusive,
      previousEndExclusive: startInclusive,
    };
  }

  if (preset === "current_quarter") {
    const startInclusive = startOfUtcQuarter(now);
    const endExclusive = startOfUtcDay(addUtcDays(now, 1));
    const previousStartInclusive = startOfUtcQuarter(addUtcDays(startInclusive, -1));
    return {
      preset,
      startInclusive,
      endExclusive,
      timezone: "UTC",
      previousStartInclusive,
      previousEndExclusive: startInclusive,
    };
  }

  if (preset === "current_year") {
    const startInclusive = startOfUtcYear(now);
    const endExclusive = startOfUtcDay(addUtcDays(now, 1));
    const previousStartInclusive = new Date(Date.UTC(now.getUTCFullYear() - 1, 0, 1));
    return {
      preset,
      startInclusive,
      endExclusive,
      timezone: "UTC",
      previousStartInclusive,
      previousEndExclusive: startInclusive,
    };
  }

  // custom
  if (!filters.start || !filters.end) {
    throw validationError("Custom date range requires start and end");
  }
  const startInclusive = new Date(filters.start);
  const endExclusive = new Date(filters.end);
  if (!(startInclusive < endExclusive)) {
    throw validationError("start must be before end");
  }
  const days = Math.ceil((endExclusive.getTime() - startInclusive.getTime()) / 86_400_000);
  if (days > MAX_CUSTOM_DAYS) {
    throw validationError(`Custom range exceeds ${MAX_CUSTOM_DAYS} days`);
  }
  const span = endExclusive.getTime() - startInclusive.getTime();
  return {
    preset: "custom",
    startInclusive,
    endExclusive,
    timezone: "UTC",
    previousStartInclusive: new Date(startInclusive.getTime() - span),
    previousEndExclusive: startInclusive,
  };
}

/** Pure helper for unit tests */
export function cohortConversionRate(converted: number, eligible: number): number | null {
  if (eligible <= 0) return null;
  return converted / eligible;
}

export function safePercent(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return numerator / denominator;
}
