# Owner quick start

## Open the center

1. Sign in at `https://brightlinephotography.com/admin/login` after the production release.
2. Choose **Accounting & Compliance** in the admin sidebar, or open `https://brightlinephotography.com/admin/accounting`.

The Accounting & Compliance Center is not deployed to production yet. Local development uses the isolated database `brightline_business_accounting_dev`. Start it with `npm run dev` from the project directory and open `http://localhost:3000/admin/accounting`.

## Set up a business

1. Open **Businesses** and choose **Create proposed business**. The profile starts as Proposed.
2. Add a brand with **Add brand**, then choose the business in that brand's **Assign** control.
3. Open **Registrations** and add a registration record.

## Upload documents

1. Open **Documents**, choose the file, title, category, and related business or registration, and choose **Upload**.
2. Every file is validated and scanned for malware before it becomes available. A clean file is Available. An infected file or a file that fails validation is Rejected.
3. If the scanner fails or is unavailable, the file stays Quarantined and cannot be previewed, downloaded, or exported. Choose **Scan again** to retry. There is no manual release.
4. In production, Vercel cannot run the scanner, so uploads stay quarantined until a scanning service is approved. This is the restricted mode described in `RELEASE-READINESS.md`.
5. Files are stored only in the private accounting bucket, never in the public photography bucket.

Personal tax documents stay hidden from accountants until you choose **Share with accountant**.

## Record registration status

Open the registration for editing. To mark it Active or verified, attach supporting evidence that passed the malware scan and check **Owner confirmation**. Enter only registration numbers, EINs, and statuses taken from official documents; leave fields empty when the business is not formed yet.

## Record finances

- **Compliance**: add obligations and due dates.
- **Accounts**: add financial accounts. Only the last four characters of an account identifier are stored.
- **Transactions**: record transactions or import a CSV file. Map columns, preview rows, and confirm the import. Historical activity keeps its original ownership and stays unassigned to a legal entity unless you explicitly assign it.
- **Expenses**: manage categories. Review and categorize transactions on **Transactions**.
- **Assets**: record equipment purchases. Depreciation review remains for the accountant.
- **Documents**: attach receipts to transactions. Only scanned, Available files can be opened.
- **Tax years**: open a tax-year workspace for an entity and year.

## Share records with an accountant

1. Open **Reports & exports** and generate a package. Download the ZIP from the private link. Links expire after 24 hours.
2. Open **Accountant access**, enter the accountant's email, select the businesses they may access, and choose **Create invitation**.
3. Copy the invitation link and send it yourself. No email is sent.
4. New invitations are read-only. Review notes, uploads, and category editing are off unless you enable them.
5. Use **End active sessions** or **Revoke access** to stop access.

The accountant accepts the invitation, sets a password, and can enable an authenticator app on **Settings**. After that, sign-in requires the authenticator code.

The application does not calculate taxes, decide deductions, or file anything.
