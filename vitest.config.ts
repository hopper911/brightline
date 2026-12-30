import { existsSync } from "fs";
import { configDefaults, defineConfig } from "vitest/config";
import path from "path";

// Accounting/auth integration suites need the isolated local database configured in
// `.env.development.local` and refuse to run anywhere else; skip them where it is absent (CI).
const localDatabaseSuites = existsSync(path.resolve(__dirname, ".env.development.local"))
  ? []
  : ["lib/auth-sessions.integration.test.ts", "lib/business-accounting/*.integration.test.ts"];

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    include: ["app/**/*.test.{ts,tsx}", "lib/**/*.test.{ts,tsx}"],
    exclude: [...configDefaults.exclude, ...localDatabaseSuites],
    // Local accounting and MFA suites share one database and one private
    // storage directory. Parallel files previously produced intermittent
    // TOTP and concurrent-upload failures.
    fileParallelism: localDatabaseSuites.length === 0 ? false : true,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./"),
    },
  },
});
