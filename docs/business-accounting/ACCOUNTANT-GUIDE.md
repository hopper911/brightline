# Accountant guide

## Accepting an invitation

Open the invitation link provided by the owner. Choose a password with at least 12 characters. The account starts with read-only permissions and access limited to the businesses selected by the owner. Sign in at `https://brightlinephotography.com/accountant/login` after the production release. Invitation links can be used once and expire.

The accountant portal is not available in production until the release is approved. The owner creates each invitation. No accountant receives access automatically.

## Multi-factor authentication

Open **Settings** in the accountant portal and choose **Set up authenticator**. Add the setup key to an authenticator app, then enter the displayed code to enable it. After that, sign-in asks for the authenticator code. Each code can be used once. If a code was already used, wait for the next code. After 8 sign-in attempts within 15 minutes, sign-in is paused temporarily.

## Access scope

The dashboard lists the legal entities and brands assigned to you. You see records for the legal entities and brands granted by the owner. Records outside that scope do not appear in lists, reports, exports, or downloads. Restricted personal tax documents appear only after the owner shares them.

## Portal sections

Existing sections remain: dashboard, invoices, payments, transactions, expenses, receipts, reports, documents, and settings.

Added sections:

- **Transactions** includes imported and recorded accounting transactions within your access. Linked records that are excluded from totals are marked.
- **Documents** also lists business documents within your access that passed the malware scan. Accountant uploads are disabled; ask the owner to upload documents. Quarantined and rejected documents are not available. Downloads use short-lived private links.
- **Registrations** shows registration records, supporting documents, and formation checklist items.
- **Tax years** shows preparation workspaces, documents for the tax year, and compliance obligations in the period.
- **Requests** lets you ask for missing receipts, classification answers, statements, reconciliation, registration documents, tax clarification, and historical expense verification. The discussion is kept with each request. The owner marks requests resolved.
- **Packages** generates a private ZIP for the businesses in your access.

## Export package contents

The ZIP contains the business profile, registration summary, transactions, invoice, payment, expense, equipment, and financial account registers, reconciliation summary, missing documents, pending questions, document index, included documents, and `manifest.json`. The manifest lists the generation date, period, scope, included files, record counts, totals, missing records, and unresolved classifications.

Figures are provisional bookkeeping records. They are not audited or CPA-certified financial statements.
