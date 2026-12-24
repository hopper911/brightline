# User manual: Business, Accounting & Compliance Center

## Access the Business Center

Sign in to the admin area and choose **Accounting & Compliance** in the Insight section of the sidebar, or open `/admin/accounting`. The section navigation links to each area and to Studio finance and the accountant portal.

The overview shows entity, brand, and tax-year selectors. Totals come from stored records and are labeled provisional. When a selection has no records, the page shows an empty state.

## Create a business profile

1. Open **Businesses**.
2. Under legal entities, enter the proposed business name. The formation jurisdiction defaults to New Jersey.
3. Choose **Create proposed business**. The profile starts with status Proposed and legal structure Undecided, and receives a formation checklist.
4. Add owners, addresses, registered agent, and tax profile details on the profile.
5. Assign brands such as MiroTech Solutions or Bright Line Photography to the entity when ownership is decided.

On **Settings**, **Load demonstration brands** creates the MiroTech Solutions and Bright Line Photography brand profiles and the default expense categories. These brands are not assigned to a legal entity.

## Register a business record

1. Open **Registrations**.
2. Review the formation checklist. Each item can be required, not applicable, or awaiting professional review. Official reference links are listed on the page.
3. Add a registration with its type, agency, and jurisdiction. Enter fees and deadlines yourself.
4. Upload the supporting document on **Documents** and link it to the registration.
5. To set the status to Active or mark the registration verified, attach the supporting document and check owner confirmation.

The registration list supports search, status, jurisdiction, entity, and verification filters, sorting, and overdue indicators.

## Upload formation documents

1. Open **Documents**.
2. Choose a title, category, entity or brand, and file.
3. Upload the file. Each file is validated and scanned for malware. Clean files become Available. Infected files and files that fail validation are Rejected. If the scanner fails or is unavailable, the file stays Quarantined until **Scan again** clears it; there is no manual release. Accountants and export packages receive Available documents only.
4. Open a document to view versions and access history, archive it, set expiration and retention, or share a restricted document with accountants.

## Organize historical expenses

Open **Transactions** to record a transaction manually. Choose its type, account, entity or brand, and ownership context, such as pre-formation or personal historical. Expense categories are managed on the **Expenses** page. Link a transaction to an existing payment or expense when it represents the same event, so it is not counted twice.

## Import financial records

1. Open **Transactions** and upload a CSV file. Select the financial account and ownership context.
2. Open the import to map the date, description, amount, and type columns.
3. Preview the rows. Invalid rows and duplicates are marked.
4. Confirm the import and choose the brand assignment.

The source file is stored privately. Importing the same rows again skips duplicates. Historical rows stay unassigned to a legal entity unless you explicitly choose entity ownership.

## Track registration deadlines

**Registrations** shows renewal deadlines and marks overdue registrations. **Compliance** lists obligations by upcoming, overdue, monthly, annual, completed, and review views. Reminders appear inside the application.

## Add business assets

Open **Assets** and record the asset name, type, purchase date, price, vendor, and business-use percentage. Depreciation review starts as not reviewed for the accountant. Depreciation is not calculated automatically.

## Invite an accountant

1. Open **Accountant access**.
2. Enter the accountant's email and select the legal entities or brands they may access.
3. Create the invitation. Copy the invitation link and share it yourself. No email is sent.
4. Change permissions or scope, end sessions, or revoke access from the same page.

## Generate an accountant package

1. Open **Reports & exports**.
2. Select the entity, brand, tax year or custom period, and document categories.
3. Generate the package and download the ZIP from the private link. The package includes CSV registers, a document index, included documents, and `manifest.json`. Packages are not emailed.
