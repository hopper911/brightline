export const DEMO_BRANDS = [
  {
    slug: "mirotech-solutions",
    name: "MiroTech Solutions",
    website: "https://mirotech.solutions",
    industry: "Technology consulting",
    services:
      "Technology consulting; Forward deployed engineering; Business systems engineering; Integration and automation; Applied AI and data",
    description: "Demonstration brand profile. Legal structure has not been decided.",
  },
  {
    slug: "bright-line-photography",
    name: "Bright Line Photography",
    website: "https://brightlinephotography.com",
    industry: "Photography",
    services:
      "Architecture and real estate photography; Campaign and advertising photography; Corporate and executive photography",
    description: "Demonstration brand profile. Legal structure has not been decided.",
  },
] as const;

export const FORMATION_CHECKLIST = [
  { key: "legal_structure", label: "Legal structure selection" },
  { key: "name_availability", label: "Business name availability" },
  { key: "registered_agent", label: "Registered agent selection" },
  { key: "certificate_of_formation", label: "Certificate of formation" },
  { key: "operating_agreement", label: "Operating agreement" },
  { key: "ein", label: "Employer Identification Number" },
  { key: "state_tax_registration", label: "Applicable state tax registration" },
  { key: "alternate_name", label: "Alternate business name registration" },
  { key: "business_banking", label: "Business banking" },
  { key: "business_insurance", label: "Business insurance" },
  { key: "client_agreements", label: "Client service agreements" },
  { key: "local_requirements", label: "Local business requirements" },
  { key: "annual_reporting", label: "Annual reporting" },
] as const;

export const OFFICIAL_REFERENCES = [
  { label: "New Jersey business registration", url: "https://www.njportal.com/DOR/BusinessFormation/" },
  { label: "New Jersey Division of Taxation", url: "https://www.nj.gov/treasury/taxation/" },
  { label: "IRS Employer Identification Number", url: "https://www.irs.gov/businesses/small-businesses-self-employed/apply-for-an-employer-identification-number-ein-online" },
  { label: "New York Department of State, Division of Corporations", url: "https://dos.ny.gov/division-corporations" },
  { label: "New York Department of Taxation and Finance", url: "https://www.tax.ny.gov/" },
  { label: "FinCEN", url: "https://www.fincen.gov/" },
  { label: "U.S. Small Business Administration: licenses and permits", url: "https://www.sba.gov/business-guide/launch-your-business/apply-licenses-permits" },
] as const;

export const DEFAULT_EXPENSE_CATEGORIES = [
  "Photography equipment",
  "Cameras and lenses",
  "Lighting and accessories",
  "Computer equipment",
  "External storage",
  "Software subscriptions",
  "Hosting and infrastructure",
  "Database services",
  "AI and API services",
  "Website domains",
  "Marketing and advertising",
  "Office expenses",
  "Professional services",
  "Contractor expenses",
  "Insurance",
  "Transportation",
  "Business travel",
  "Education and training",
  "Legal and formation costs",
  "Banking and processing fees",
  "Other expenses",
] as const;

export const DOCUMENT_CATEGORY_LABELS: Record<string, string> = {
  CORPORATE_RECORDS: "Corporate records",
  GOVERNMENT_REGISTRATIONS: "Government registrations",
  ACCOUNTING: "Accounting",
  BANKING: "Banking",
  TAX_DOCUMENTATION: "Tax documentation",
  LEGAL: "Legal",
  ASSETS: "Assets",
  ACCOUNTANT_CORRESPONDENCE: "Accountant correspondence",
  PERSONAL_TAX: "Personal tax documents (restricted)",
};

export const TRANSACTION_TYPE_LABELS: Record<string, string> = {
  INCOME: "Income",
  EXPENSE: "Expense",
  REFUND: "Refund",
  TRANSFER: "Transfer",
  OWNER_CONTRIBUTION: "Owner contribution",
  OWNER_DISTRIBUTION: "Owner distribution",
  LOAN_PAYMENT: "Loan payment",
  EQUIPMENT_PURCHASE: "Equipment purchase",
  STARTUP_EXPENSE: "Startup expense",
  REIMBURSEMENT: "Reimbursement",
  PAYMENT_PROCESSING_FEE: "Payment processing fee",
};

export const ACCOUNTING_NAV = [
  { href: "/admin/accounting", label: "Overview" },
  { href: "/admin/accounting/businesses", label: "Businesses" },
  { href: "/admin/accounting/registrations", label: "Registrations" },
  { href: "/admin/accounting/accounts", label: "Accounts" },
  { href: "/admin/accounting/transactions", label: "Transactions" },
  { href: "/admin/accounting/invoices", label: "Invoices" },
  { href: "/admin/accounting/payments", label: "Payments" },
  { href: "/admin/accounting/expenses", label: "Expenses" },
  { href: "/admin/accounting/receipts", label: "Receipts" },
  { href: "/admin/accounting/assets", label: "Assets" },
  { href: "/admin/accounting/taxes", label: "Tax years" },
  { href: "/admin/accounting/compliance", label: "Compliance" },
  { href: "/admin/accounting/documents", label: "Documents" },
  { href: "/admin/accounting/reports", label: "Reports & exports" },
  { href: "/admin/accounting/accountant", label: "Accountant access" },
  { href: "/admin/accounting/settings", label: "Settings" },
] as const;

export function labelize(value: string | null | undefined): string {
  if (!value) return "—";
  return value
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
