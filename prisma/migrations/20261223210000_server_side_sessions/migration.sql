-- Additive: server-side owner and accountant sessions, and an owner authenticator factor.

CREATE TABLE "AccountantSession" (
    "id" TEXT NOT NULL,
    "accountantAccessId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "AccountantSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AdminSession" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "revokedReason" TEXT,
    "mfaVerified" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "AdminSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AdminMfaFactor" (
    "id" TEXT NOT NULL,
    "secretEncrypted" TEXT NOT NULL,
    "enabledAt" TIMESTAMP(3),
    "lastUsedStep" INTEGER,
    "recoveryCodeHashes" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdminMfaFactor_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AccountantSession_accountantAccessId_idx" ON "AccountantSession"("accountantAccessId");
CREATE INDEX "AccountantSession_expiresAt_idx" ON "AccountantSession"("expiresAt");
CREATE INDEX "AdminSession_expiresAt_idx" ON "AdminSession"("expiresAt");

ALTER TABLE "AccountantSession" ADD CONSTRAINT "AccountantSession_accountantAccessId_fkey" FOREIGN KEY ("accountantAccessId") REFERENCES "AccountantAccess"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Sensitive-table RLS, following 20261221190000_business_accounting_center.
-- The runtime policy is created here as well so sign-in keeps working before
-- scripts/db/runtime-role.sql is re-run.
DO $$
DECLARE
  t text;
  app_role text := current_user;
  has_runtime boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'brightline_runtime');
BEGIN
  FOREACH t IN ARRAY ARRAY['AccountantSession', 'AdminSession', 'AdminMfaFactor']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS app_all ON %I', t);
    EXECUTE format('CREATE POLICY app_all ON %I FOR ALL TO %I USING (true) WITH CHECK (true)', t, app_role);
    IF has_runtime THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I TO brightline_runtime', t);
      EXECUTE format('DROP POLICY IF EXISTS app_runtime ON %I', t);
      EXECUTE format('CREATE POLICY app_runtime ON %I FOR ALL TO brightline_runtime USING (true) WITH CHECK (true)', t);
    END IF;
  END LOOP;
END $$;
