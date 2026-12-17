/** CSV helpers — formula-injection safe, quoted fields */

export function escapeCsvCell(raw: unknown): string {
  let s = raw == null ? "" : String(raw);
  // Prevent spreadsheet formula injection
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(rows: Array<Record<string, unknown>>, columns: string[]): string {
  const header = columns.map(escapeCsvCell).join(",");
  const body = rows.map((r) => columns.map((c) => escapeCsvCell(r[c])).join(",")).join("\n");
  return `${header}\n${body}\n`;
}

export function buildExportDocument(input: {
  title: string;
  periodLabel: string;
  generatedAt: string;
  environment: string;
  filters: Record<string, unknown>;
  columns: string[];
  rows: Array<Record<string, unknown>>;
  maxRows?: number;
}) {
  const max = input.maxRows ?? 5000;
  const sliced = input.rows.slice(0, max);
  const meta = [
    ["report_title", input.title],
    ["reporting_period", input.periodLabel],
    ["generated_at", input.generatedAt],
    ["environment", input.environment],
    ["filters", JSON.stringify(input.filters)],
    ["row_count", String(sliced.length)],
    ["truncated", sliced.length < input.rows.length ? "true" : "false"],
  ];
  const metaCsv = toCsv(
    meta.map(([k, v]) => ({ key: k, value: v })),
    ["key", "value"]
  );
  const dataCsv = toCsv(sliced, input.columns);
  return `# Studio OS analytics export (metadata)\n${metaCsv}\n# data\n${dataCsv}`;
}
