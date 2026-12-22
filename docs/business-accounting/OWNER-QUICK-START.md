# Owner quick start

## Open the center

1. Sign in at `/admin/login`.
2. Choose **Accounting & Compliance** in the admin sidebar, or open `/admin/accounting`.

Local development uses the isolated database `brightline_business_accounting_dev`. Start it with `npm run dev` from the project directory.

## Set up a business

1. Open **Businesses** and choose **Create proposed business**. The profile starts as Proposed.
2. Add a brand with **Add brand**, then choose the business in that brand's **Assign** control.
3. Open **Registrations** and add a registration record.

## Upload and release documents

1. Open **Documents**, choose the file, title, category, and related business or registration, and choose **Upload**.
2. The file is held in quarantine because malware scanning is unavailable.
3. Open the file from its title to inspect it.
4. Choose **Release from quarantine** when the file is acceptable. Accountants can download it and exports can include it only after release.
5. Files that fail validation are marked Rejected and cannot be released.

Personal tax documents stay hidden from accountants until you choose **Share with accountant**.

## Record registration status

Open the registration for editing. To mark it Active or verified, attach released supporting evidence and check **Owner confirmation**.

## Record finances

- **Compliance**: add obligations and due dates.
- **Accounts**: add financial accounts. Only the last four characters of an account identifier are stored.
- **Transactions**: record transactions or import a CSV file. Map columns, preview rows, and confirm the import. Historical activity keeps its original ownership and stays unassigned to a legal entity unless you explicitly assign it.
- **Expenses**: manage categories. Review and categorize transactions on **Transactions**.
- **Assets**: record equipment purchases. Depreciation review remains for the accountant.
- **Documents**: attach receipts to transactions and release them.
- **Tax years**: open a tax-year workspace for an entity and year.

## Share records with an accountant

1. Open **Reports & exports** and generate a package. Download the ZIP from the private link. Links expire after 24 hours.
2. Open **Accountant access**, enter the accountant's email, select the businesses they may access, and choose **Create invitation**.
3. Copy the invitation link and send it yourself. No email is sent.
4. New invitations are read-only. Review notes, uploads, and category editing are off unless you enable them.
5. Use **End active sessions** or **Revoke access** to stop access.

The accountant accepts the invitation, sets a password, and can enable an authenticator app on **Settings**. After that, sign-in requires the authenticator code.

The application does not calculate taxes, decide deductions, or file anything.
