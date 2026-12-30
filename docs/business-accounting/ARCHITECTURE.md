# Architecture: Business, Accounting & Compliance Center

The center extends the existing Studio OS application in the Bright Line repository. It reuses the owner admin session, the accountant portal, the existing invoice, payment, expense, receipt, and document records, private storage, and the `archiver` ZIP library.

## Request flow

```mermaid
flowchart LR
  Owner[Owner admin session] --> AdminAccounting["/admin/accounting"]
  Accountant[Accountant session] --> Portal["/accountant"]
  AdminAccounting --> Domain[lib/business-accounting]
  Portal --> Scope[Entity and brand authorization]
  Scope --> Domain
  Domain --> DB[(PostgreSQL)]
  Domain --> Storage[Private document storage]
  Domain --> Existing[Existing invoices, payments, expenses, receipts]
```

## Modules in `lib/business-accounting/`

| Module | Responsibility |
| --- | --- |
| `entities.ts` | Legal entities, brands, brand assignments, change history, demonstration seed |
| `registrations.ts` | Registration records, verification rules, status history, overdue calculation |
| `transactions.ts` | Transactions, source links, duplicate link prevention, financial summaries |
| `imports.ts` | CSV upload, column mapping, preview, validation, duplicate fingerprints, confirmation |
| `documents.ts` | Document upload, validation state, versions, visibility rules, access log |
| `file-validation.ts` | Extension, declared type, size, filename, and file signature checks |
| `storage.ts` | Private object storage under `accounting/business-documents/` and `accounting/exports/` |
| `access.ts` | Accountant entity and brand scope |
| `accountant-access.ts` | Invitations, acceptance, revocation, requests and messages |
| `totp.ts` | Authenticator secrets, code verification, encrypted storage |
| `export-package.ts` | Accountant package contents, manifest, and ZIP |
| `csv.ts` | CSV parsing and formula-injection protection |
| `download.ts` | Authorized document and package downloads |
| `actions.ts` | Server actions used by owner and accountant forms |

## Routes

Owner pages under `/admin/accounting`: overview, businesses, registrations, accounts, transactions, import preview, invoices, payments, expenses, receipts, assets, documents, tax years, compliance, reports and exports, accountant access, and settings.

Accountant pages added under `/accountant`: requests, registrations, tax years, packages, and invitation acceptance at `/accountant/invite/[token]`. Existing accountant pages remain and now apply entity scope.

Download routes:

- `/api/admin/accounting/documents/[id]/download`
- `/api/accountant/business-documents/[id]/download`
- `/api/admin/accounting/exports/[id]`
- `/api/accountant/business-exports/[id]`
- `/api/admin/accounting/imports/[id]/source`
- Existing `/api/accountant/download`, which now resolves the key to an authorized record.

## Financial totals

- Invoices are reported as invoiced revenue. Payments are reported as cash received.
- A transaction linked to an existing payment or expense is excluded from totals because the source record is already counted.
- Transfers, owner contributions, owner distributions, loan payments, and reimbursements are excluded from revenue and expense totals.
- Summaries are labeled provisional. When no records match a selection, the dashboard shows an empty state.

## Storage

New business documents and export packages use private keys. Outside production, `BUSINESS_ACCOUNTING_LOCAL_STORAGE=1` stores files in the ignored directory `.business-accounting-storage/`. Otherwise files are stored as private R2 objects. Downloads through record routes stream local files or redirect to signed URLs that expire after 120 seconds.

## Deferred

- Live bank or payment processor integrations.
- External notification delivery.
- Automatic tax calculations, depreciation, filings, and government submissions.
- Malware scanning service.
- Changes to `.vercelignore`, which excludes the accountant portal from CLI uploads.
