-- Least-privilege runtime role for the Brightline application.
--
-- Run as the migration/owner role (neondb_owner) AFTER `prisma migrate deploy`.
-- Re-run after every migration that adds tables or enables RLS.
-- The script is idempotent and never prints or stores a password.
--
-- Usage:
--   psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -v app_user=brightline_app \
--        -f scripts/db/runtime-role.sql
--
-- Set the login password separately (Neon console or a secure ALTER ROLE
-- executed from a secrets manager), then point runtime DATABASE_URL at
-- app_user. Keep DIRECT_URL on the owner role for migrations only.
--
-- Model:
--   brightline_runtime  NOLOGIN group: DML on public tables, sequence use,
--                       RLS policy `app_runtime` on every RLS table.
--   :app_user           LOGIN, NOBYPASSRLS, NOCREATEDB, NOCREATEROLE,
--                       member of brightline_runtime. Cannot run DDL.

\set ON_ERROR_STOP on
SET client_min_messages = warning;

SELECT set_config('brightline.app_user', :'app_user', false);

DO $$
DECLARE
  app_user text := current_setting('brightline.app_user');
BEGIN
  IF app_user IS NULL OR app_user = '' THEN
    RAISE EXCEPTION 'app_user is required';
  END IF;
  IF app_user IN ('neondb_owner', current_user) THEN
    RAISE EXCEPTION 'runtime user must differ from the migration owner';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'brightline_runtime') THEN
    CREATE ROLE brightline_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = app_user) THEN
    EXECUTE format(
      'CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS INHERIT',
      app_user
    );
  ELSE
    EXECUTE format(
      'ALTER ROLE %I NOCREATEDB NOCREATEROLE NOBYPASSRLS INHERIT',
      app_user
    );
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_roles
    WHERE rolname = app_user AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)
  ) THEN
    RAISE EXCEPTION 'runtime user % has elevated attributes', app_user;
  END IF;

  EXECUTE format('GRANT brightline_runtime TO %I', app_user);
END $$;

-- Schema: usage only, no DDL.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM brightline_runtime;
GRANT USAGE ON SCHEMA public TO brightline_runtime;

-- Data access for application tables.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO brightline_runtime;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO brightline_runtime;

-- Migration bookkeeping stays owner-only.
DO $$
BEGIN
  IF to_regclass('public."_prisma_migrations"') IS NOT NULL THEN
    REVOKE ALL ON TABLE public."_prisma_migrations" FROM brightline_runtime;
  END IF;
END $$;

-- Future tables created by the owner role receive the same DML grants.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO brightline_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO brightline_runtime;

-- RLS: every table with row security gets a runtime policy. Application-level
-- authorization (owner session, accountant grants, client tokens) remains the
-- primary control; RLS blocks any role without an explicit policy, including
-- Neon Data API roles (anonymous, authenticated, authenticator).
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS app_runtime ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY app_runtime ON public.%I FOR ALL TO brightline_runtime USING (true) WITH CHECK (true)',
      t
    );
  END LOOP;
END $$;

-- Data API roles must hold no table privileges.
DO $$
DECLARE
  r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anonymous', 'authenticated', 'authenticator'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r);
    END IF;
  END LOOP;
END $$;
