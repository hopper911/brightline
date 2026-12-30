# Database schema: Business, Accounting & Compliance Center

Migration: `prisma/migrations/20261221190000_business_accounting_center/migration.sql`. It is additive. Existing tables receive nullable columns and foreign keys. No existing table or column is dropped.

## New models

| Area | Models |
| --- | --- |
| Entities and brands | `LegalEntity`, `BusinessBrand`, `BusinessBrandAssignment`, `BusinessOwner`, `RegisteredAgent`, `BusinessAddress`, `BusinessTaxProfile`, `BusinessProfileChange` |
| Formation and registration | `FormationChecklistItem`, `BusinessRegistration`, `BusinessRegistrationStatusEvent` |
| Accounting | `FinancialAccount`, `ExpenseCategory`, `AccountingTransaction`, `TransactionImportBatch`, `TransactionImportRow`, `BusinessAsset` |
| Documents | `BusinessDocument`, `BusinessDocumentVersion`, `BusinessDocumentAccessLog` |
| Tax and compliance | `TaxYearWorkspace`, `ComplianceObligation` |
| Accountant collaboration | `AccountantEntityGrant`, `AccountantInvitation`, `AccountantRequest`, `AccountantRequestMessage`, `AccountingExportPackage` |

## Changes to existing models

- `StudioPayment`, `StudioInvoice`, `StudioExpense`, and `AccountingLedgerAdjustment`: nullable `legalEntityId`, `businessBrandId`, and `ownershipContext`.
- `AccountingReceipt` and `AccountingDocument`: nullable `legalEntityId` and `businessBrandId`.
- `AccountantAccess`: `sessionVersion`, `totpEnabled`, and `revokedAt`.

Empty entity and brand links mean the record is unassigned. Existing records are not assigned automatically.

## Data rules

- Money uses Prisma `Decimal`. New accounting amounts use `Decimal(14, 2)`.
- EINs are stored as `maskedEin`. Financial account identifiers are stored as `maskedIdentifier`.
- A legal entity starts with formation status `PROPOSED` and legal structure `UNDECIDED`.
- `REGISTERED` or `ACTIVE` formation status requires an available formation or registration document, a verified legal name, and owner confirmation.
- Registration status `ACTIVE`, or marking a registration verified, requires an available supporting document and owner confirmation.
- Imported transactions keep their original date, import source, batch, fingerprint, ownership context, and provenance note.
- Invitation tokens are stored as SHA-256 hashes.
- TOTP secrets are stored encrypted.

## Indexes and row-level security

Indexes cover entity, brand, transaction date, registration status, renewal deadline, and document fields. The migration enables and forces row-level security on the 27 new tables and creates the `app_all` policy for the application role, following `20260908180000_sensitive_table_rls`.
