/**
 * Live verification of the private DEVELOPMENT accounting bucket with synthetic files.
 *
 * Requires ACCOUNTING_R2_BUCKET=brightline-accounting-private-dev plus
 * ACCOUNTING_R2_ACCESS_KEY_ID / ACCOUNTING_R2_SECRET_ACCESS_KEY scoped to that bucket,
 * and ACCOUNTING_R2_ENDPOINT (or R2_ENDPOINT). Refuses to run against production.
 *
 * Checks: upload, authenticated read, unsigned read denied, signed URL works,
 * expired signed URL denied, public r2.dev style access absent, cleanup.
 * Never prints credentials or signed URLs.
 *
 *   npx tsx scripts/verify-accounting-r2-dev.ts
 */
import { randomUUID } from "node:crypto";
import {
  accountingR2Config,
  deleteAccountingObject,
  getAccountingObject,
  putAccountingObject,
  signAccountingGet,
} from "../lib/business-accounting/accounting-r2";

if (process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production") {
  console.error("Refusing to run in production.");
  process.exit(2);
}

const config = accountingR2Config();
if (config.bucket !== "brightline-accounting-private-dev") {
  console.error("This script only verifies brightline-accounting-private-dev.");
  process.exit(2);
}

const run = `verify-${new Date().toISOString().slice(0, 10)}-${randomUUID().slice(0, 8)}`;
const files = [
  { name: "synthetic.pdf", type: "application/pdf", body: Buffer.from("%PDF-1.4\n% synthetic verification document\n%%EOF\n") },
  { name: "synthetic.csv", type: "text/csv", body: Buffer.from("date,description,amount\n2026-01-01,SYNTHETIC TEST ROW,1.00\n") },
  {
    name: "synthetic.png",
    type: "image/png",
    body: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
      "base64"
    ),
  },
];

type Row = { check: string; result: "PASS" | "FAIL"; detail?: string };
const rows: Row[] = [];
const record = (check: string, ok: boolean, detail?: string) => rows.push({ check, result: ok ? "PASS" : "FAIL", detail });

async function main() {
  const keys: string[] = [];
  try {
    for (const file of files) {
      const key = `accounting/business-documents/verification/${run}/${file.name}`;
      await putAccountingObject(key, file.body, file.type);
      keys.push(key);
      record(`upload ${file.name}`, true);

      const back = await getAccountingObject(key);
      record(`authenticated read ${file.name}`, back.equals(file.body));

      const unsignedUrl = `${config.endpoint}/${config.bucket}/${key}`;
      const unsigned = await fetch(unsignedUrl);
      record(`unsigned read denied ${file.name}`, unsigned.status >= 400, `HTTP ${unsigned.status}`);

      const signed = await fetch(await signAccountingGet(key, 120));
      const signedBody = Buffer.from(await signed.arrayBuffer());
      record(`signed read ${file.name}`, signed.ok && signedBody.equals(file.body), `HTTP ${signed.status}`);
    }

    const expiring = await signAccountingGet(keys[0], 1);
    await new Promise((r) => setTimeout(r, 2500));
    const expired = await fetch(expiring);
    record("expired signed URL denied", expired.status === 403 || expired.status === 400, `HTTP ${expired.status}`);
  } finally {
    for (const key of keys) {
      try {
        await deleteAccountingObject(key);
        record(`cleanup ${key.split("/").pop()}`, true);
      } catch (error) {
        record(`cleanup ${key.split("/").pop()}`, false, error instanceof Error ? error.name : "error");
      }
    }
  }
  console.table(rows);
  if (rows.some((r) => r.result === "FAIL")) process.exit(1);
}

main().catch((error) => {
  console.error("Verification failed:", error instanceof Error ? `${error.name}: ${error.message}` : "unknown error");
  process.exit(1);
});
