-- CreateEnum
CREATE TYPE "LegalStructure" AS ENUM ('UNDECIDED', 'PRE_FORMATION', 'SOLE_PROPRIETORSHIP', 'SINGLE_MEMBER_LLC', 'MULTI_MEMBER_LLC', 'CORPORATION', 'PARTNERSHIP');

-- CreateEnum
CREATE TYPE "FormationStatus" AS ENUM ('PROPOSED', 'PREPARING', 'SUBMITTED', 'REGISTERED', 'ACTIVE', 'SUSPENDED', 'DISSOLVED');

-- CreateEnum
CREATE TYPE "ChecklistApplicability" AS ENUM ('REQUIRED', 'NOT_APPLICABLE', 'AWAITING_PROFESSIONAL_REVIEW');

-- CreateEnum
CREATE TYPE "ChecklistItemStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'BLOCKED');

-- CreateEnum
CREATE TYPE "RegistrationStatus" AS ENUM ('PLANNED', 'PREPARING', 'SUBMITTED', 'PENDING', 'ACTIVE', 'EXPIRED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "FinancialAccountType" AS ENUM ('BUSINESS_CHECKING', 'BUSINESS_SAVINGS', 'CREDIT_CARD', 'PAYMENT_PROCESSOR', 'LOAN', 'OWNER_CONTRIBUTION', 'HISTORICAL_PERSONAL');

-- CreateEnum
CREATE TYPE "FinancialAccountStatus" AS ENUM ('ACTIVE', 'CLOSED', 'HISTORICAL');

-- CreateEnum
CREATE TYPE "AccountingTransactionType" AS ENUM ('INCOME', 'EXPENSE', 'REFUND', 'TRANSFER', 'OWNER_CONTRIBUTION', 'OWNER_DISTRIBUTION', 'LOAN_PAYMENT', 'EQUIPMENT_PURCHASE', 'STARTUP_EXPENSE', 'REIMBURSEMENT', 'PAYMENT_PROCESSING_FEE');

-- CreateEnum
CREATE TYPE "TransactionReviewStatus" AS ENUM ('UNREVIEWED', 'NEEDS_REVIEW', 'REVIEWED', 'QUESTION');

-- CreateEnum
CREATE TYPE "ReconciliationStatus" AS ENUM ('UNRECONCILED', 'RECONCILED', 'DISPUTED');

-- CreateEnum
CREATE TYPE "OwnershipContext" AS ENUM ('UNASSIGNED', 'PRE_FORMATION', 'PERSONAL_HISTORICAL', 'ENTITY');

-- CreateEnum
CREATE TYPE "ImportBatchStatus" AS ENUM ('UPLOADED', 'MAPPED', 'PREVIEWED', 'CONFIRMED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DocumentCategory" AS ENUM ('CORPORATE_RECORDS', 'GOVERNMENT_REGISTRATIONS', 'ACCOUNTING', 'BANKING', 'TAX_DOCUMENTATION', 'LEGAL', 'ASSETS', 'ACCOUNTANT_CORRESPONDENCE', 'PERSONAL_TAX');

-- CreateEnum
CREATE TYPE "DocumentStorageStatus" AS ENUM ('QUARANTINED', 'AVAILABLE', 'REJECTED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "DocumentReviewStatus" AS ENUM ('NOT_REVIEWED', 'IN_REVIEW', 'REVIEWED', 'NEEDS_CHANGES');

-- CreateEnum
CREATE TYPE "TaxPreparationStatus" AS ENUM ('NOT_STARTED', 'COLLECTING_DOCUMENTS', 'UNDER_REVIEW', 'MISSING_INFORMATION', 'READY_FOR_ACCOUNTANT', 'ACCOUNTANT_COMPLETED', 'FILED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ComplianceStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'COMPLETED', 'AWAITING_PROFESSIONAL_REVIEW', 'NOT_APPLICABLE');

-- CreateEnum
CREATE TYPE "AccountantRequestType" AS ENUM ('MISSING_RECEIPT', 'UNCLEAR_EXPENSE_CLASSIFICATION', 'MISSING_BANK_STATEMENT', 'UNRECONCILED_TRANSACTION', 'MISSING_REGISTRATION_DOCUMENT', 'TAX_CLARIFICATION', 'HISTORICAL_EXPENSE_VERIFICATION');

-- CreateEnum
CREATE TYPE "AccountantRequestStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'WAITING_ON_OWNER', 'RESOLVED', 'CLOSED');

-- CreateEnum
CREATE TYPE "AssetDepreciationReviewStatus" AS ENUM ('NOT_REVIEWED', 'AWAITING_ACCOUNTANT', 'REVIEWED');

-- AlterTable
ALTER TABLE "StudioPayment" ADD COLUMN     "businessBrandId" TEXT,
ADD COLUMN     "legalEntityId" TEXT,
ADD COLUMN     "ownershipContext" TEXT;

-- AlterTable
ALTER TABLE "StudioInvoice" ADD COLUMN     "businessBrandId" TEXT,
ADD COLUMN     "legalEntityId" TEXT,
ADD COLUMN     "ownershipContext" TEXT;

-- AlterTable
ALTER TABLE "StudioExpense" ADD COLUMN     "businessBrandId" TEXT,
ADD COLUMN     "legalEntityId" TEXT,
ADD COLUMN     "ownershipContext" TEXT;

-- AlterTable
ALTER TABLE "AccountantAccess" ADD COLUMN     "revokedAt" TIMESTAMP(3),
ADD COLUMN     "sessionVersion" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "totpEnabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "AccountingLedgerAdjustment" ADD COLUMN     "businessBrandId" TEXT,
ADD COLUMN     "legalEntityId" TEXT,
ADD COLUMN     "ownershipContext" TEXT;

-- AlterTable
ALTER TABLE "AccountingReceipt" ADD COLUMN     "businessBrandId" TEXT,
ADD COLUMN     "legalEntityId" TEXT;

-- AlterTable
ALTER TABLE "AccountingDocument" ADD COLUMN     "businessBrandId" TEXT,
ADD COLUMN     "legalEntityId" TEXT;

-- CreateTable
CREATE TABLE "LegalEntity" (
    "id" TEXT NOT NULL,
    "proposedName" TEXT NOT NULL,
    "verifiedLegalName" TEXT,
    "description" TEXT,
    "industry" TEXT,
    "website" TEXT,
    "formationJurisdiction" TEXT,
    "formationDate" TIMESTAMP(3),
    "legalStructure" "LegalStructure" NOT NULL DEFAULT 'UNDECIDED',
    "formationStatus" "FormationStatus" NOT NULL DEFAULT 'PROPOSED',
    "registrationIdentifier" TEXT,
    "maskedEin" TEXT,
    "contactEmail" TEXT,
    "contactPhone" TEXT,
    "fiscalYearStartMonth" INTEGER NOT NULL DEFAULT 1,
    "isDemonstration" BOOLEAN NOT NULL DEFAULT false,
    "registrationVerifiedAt" TIMESTAMP(3),
    "registrationVerifiedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LegalEntity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessBrand" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "industry" TEXT,
    "website" TEXT,
    "services" TEXT,
    "isDemonstration" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessBrand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessBrandAssignment" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "legalEntityId" TEXT NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMP(3),
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusinessBrandAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessOwner" (
    "id" TEXT NOT NULL,
    "legalEntityId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT,
    "ownershipPercent" DECIMAL(5,2),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessOwner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegisteredAgent" (
    "id" TEXT NOT NULL,
    "legalEntityId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "organization" TEXT,
    "addressLine1" TEXT,
    "addressLine2" TEXT,
    "city" TEXT,
    "region" TEXT,
    "postalCode" TEXT,
    "country" TEXT DEFAULT 'US',
    "isCurrent" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RegisteredAgent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessAddress" (
    "id" TEXT NOT NULL,
    "legalEntityId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'MAILING',
    "addressLine1" TEXT NOT NULL,
    "addressLine2" TEXT,
    "city" TEXT,
    "region" TEXT,
    "postalCode" TEXT,
    "country" TEXT DEFAULT 'US',
    "isCurrent" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessAddress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessTaxProfile" (
    "id" TEXT NOT NULL,
    "legalEntityId" TEXT NOT NULL,
    "taxClassification" TEXT,
    "verificationStatus" TEXT NOT NULL DEFAULT 'UNVERIFIED',
    "accountingMethodStatus" TEXT NOT NULL DEFAULT 'UNDETERMINED',
    "fiscalYearStartMonth" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessTaxProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessProfileChange" (
    "id" TEXT NOT NULL,
    "legalEntityId" TEXT,
    "brandId" TEXT,
    "field" TEXT NOT NULL,
    "previousValue" TEXT,
    "newValue" TEXT,
    "changedBy" TEXT NOT NULL DEFAULT 'owner',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusinessProfileChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FormationChecklistItem" (
    "id" TEXT NOT NULL,
    "legalEntityId" TEXT,
    "brandId" TEXT,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "jurisdiction" TEXT,
    "applicability" "ChecklistApplicability" NOT NULL DEFAULT 'AWAITING_PROFESSIONAL_REVIEW',
    "status" "ChecklistItemStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "officialUrl" TEXT,
    "notes" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FormationChecklistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessRegistration" (
    "id" TEXT NOT NULL,
    "legalEntityId" TEXT NOT NULL,
    "brandId" TEXT,
    "registrationType" TEXT NOT NULL,
    "governmentAgency" TEXT,
    "jurisdiction" TEXT NOT NULL,
    "applicability" "ChecklistApplicability" NOT NULL DEFAULT 'AWAITING_PROFESSIONAL_REVIEW',
    "status" "RegistrationStatus" NOT NULL DEFAULT 'PLANNED',
    "referenceNumber" TEXT,
    "filingDate" TIMESTAMP(3),
    "effectiveDate" TIMESTAMP(3),
    "expirationDate" TIMESTAMP(3),
    "renewalDeadline" TIMESTAMP(3),
    "filingCost" DECIMAL(12,2),
    "officialWebsite" TEXT,
    "assignedOwner" TEXT,
    "accountantReview" TEXT,
    "attorneyReview" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "verificationDate" TIMESTAMP(3),
    "verifiedBy" TEXT,
    "internalNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessRegistrationStatusEvent" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "fromStatus" "RegistrationStatus",
    "toStatus" "RegistrationStatus" NOT NULL,
    "note" TEXT,
    "actor" TEXT NOT NULL DEFAULT 'owner',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusinessRegistrationStatusEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinancialAccount" (
    "id" TEXT NOT NULL,
    "nickname" TEXT NOT NULL,
    "institution" TEXT,
    "accountType" "FinancialAccountType" NOT NULL,
    "legalEntityId" TEXT,
    "brandId" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "maskedIdentifier" TEXT,
    "openingDate" TIMESTAMP(3),
    "status" "FinancialAccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "lastReconciledAt" TIMESTAMP(3),
    "reconciliationNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinancialAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseCategory" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "accountantRecommendation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpenseCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountingTransaction" (
    "id" TEXT NOT NULL,
    "transactionDate" TIMESTAMP(3) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "type" "AccountingTransactionType" NOT NULL,
    "financialAccountId" TEXT,
    "counterparty" TEXT,
    "legalEntityId" TEXT,
    "brandId" TEXT,
    "projectId" TEXT,
    "invoiceId" TEXT,
    "paymentId" TEXT,
    "expenseId" TEXT,
    "categoryId" TEXT,
    "businessPurpose" TEXT,
    "taxAmount" DECIMAL(14,2),
    "reviewStatus" "TransactionReviewStatus" NOT NULL DEFAULT 'UNREVIEWED',
    "reconciliationStatus" "ReconciliationStatus" NOT NULL DEFAULT 'UNRECONCILED',
    "importSource" TEXT NOT NULL DEFAULT 'MANUAL',
    "importBatchId" TEXT,
    "importFingerprint" TEXT,
    "ownershipContext" "OwnershipContext" NOT NULL DEFAULT 'UNASSIGNED',
    "provenanceNote" TEXT,
    "countsTowardTotals" BOOLEAN NOT NULL DEFAULT true,
    "classificationQuestion" TEXT,
    "notes" TEXT,
    "transferPairId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountingTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransactionImportBatch" (
    "id" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "storageKey" TEXT,
    "financialAccountId" TEXT,
    "legalEntityId" TEXT,
    "brandId" TEXT,
    "ownershipContext" "OwnershipContext" NOT NULL DEFAULT 'PRE_FORMATION',
    "status" "ImportBatchStatus" NOT NULL DEFAULT 'UPLOADED',
    "headers" JSONB,
    "columnMapping" JSONB,
    "rowCount" INTEGER NOT NULL DEFAULT 0,
    "importedCount" INTEGER NOT NULL DEFAULT 0,
    "duplicateCount" INTEGER NOT NULL DEFAULT 0,
    "invalidCount" INTEGER NOT NULL DEFAULT 0,
    "fileHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TransactionImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransactionImportRow" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "rowNumber" INTEGER NOT NULL,
    "raw" JSONB NOT NULL,
    "normalizedDate" TIMESTAMP(3),
    "normalizedAmount" DECIMAL(14,2),
    "description" TEXT,
    "fingerprint" TEXT,
    "validationError" TEXT,
    "isDuplicate" BOOLEAN NOT NULL DEFAULT false,
    "missingInfo" TEXT,
    "importedTransactionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransactionImportRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessAsset" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "assetType" TEXT NOT NULL,
    "purchaseDate" TIMESTAMP(3),
    "purchasePrice" DECIMAL(14,2),
    "vendor" TEXT,
    "brandId" TEXT,
    "legalEntityId" TEXT,
    "manufacturer" TEXT,
    "model" TEXT,
    "serialNumber" TEXT,
    "businessUsePercent" DECIMAL(5,2),
    "condition" TEXT,
    "disposalDate" TIMESTAMP(3),
    "disposalProceeds" DECIMAL(14,2),
    "depreciationReviewStatus" "AssetDepreciationReviewStatus" NOT NULL DEFAULT 'NOT_REVIEWED',
    "categoryId" TEXT,
    "transactionId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessDocument" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" "DocumentCategory" NOT NULL,
    "legalEntityId" TEXT,
    "brandId" TEXT,
    "taxYear" INTEGER,
    "transactionId" TEXT,
    "registrationId" TEXT,
    "assetId" TEXT,
    "financialAccountId" TEXT,
    "requestId" TEXT,
    "storageKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT,
    "storageStatus" "DocumentStorageStatus" NOT NULL DEFAULT 'QUARANTINED',
    "quarantineReason" TEXT,
    "reviewStatus" "DocumentReviewStatus" NOT NULL DEFAULT 'NOT_REVIEWED',
    "restricted" BOOLEAN NOT NULL DEFAULT false,
    "sharedWithAccountant" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3),
    "renewalReminderAt" TIMESTAMP(3),
    "retentionPolicy" TEXT,
    "archivedAt" TIMESTAMP(3),
    "currentVersion" INTEGER NOT NULL DEFAULT 1,
    "uploadedBy" TEXT NOT NULL DEFAULT 'owner',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessDocumentVersion" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT,
    "uploadedBy" TEXT NOT NULL DEFAULT 'owner',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusinessDocumentVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessDocumentAccessLog" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "actorType" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusinessDocumentAccessLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaxYearWorkspace" (
    "id" TEXT NOT NULL,
    "legalEntityId" TEXT,
    "taxYear" INTEGER NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "accountingMethodStatus" TEXT NOT NULL DEFAULT 'UNDETERMINED',
    "status" "TaxPreparationStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "filingConfirmation" TEXT,
    "accountantReportNotes" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaxYearWorkspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComplianceObligation" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "legalEntityId" TEXT,
    "brandId" TEXT,
    "jurisdiction" TEXT,
    "obligationType" TEXT NOT NULL,
    "applicability" "ChecklistApplicability" NOT NULL DEFAULT 'AWAITING_PROFESSIONAL_REVIEW',
    "officialReference" TEXT,
    "dueDate" TIMESTAMP(3),
    "recurrence" TEXT NOT NULL DEFAULT 'NONE',
    "assignedPerson" TEXT,
    "status" "ComplianceStatus" NOT NULL DEFAULT 'OPEN',
    "evidenceDocumentId" TEXT,
    "lastVerifiedAt" TIMESTAMP(3),
    "reminderDaysBefore" INTEGER,
    "notes" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ComplianceObligation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountantEntityGrant" (
    "id" TEXT NOT NULL,
    "accountantAccessId" TEXT NOT NULL,
    "legalEntityId" TEXT,
    "brandId" TEXT,
    "includeUnassigned" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountantEntityGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountantInvitation" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "accountantAccessId" TEXT,
    "legalEntityIds" JSONB,
    "brandIds" JSONB,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountantInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountantRequest" (
    "id" TEXT NOT NULL,
    "requestType" "AccountantRequestType" NOT NULL,
    "title" TEXT NOT NULL,
    "requestedInformation" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "assignedOwner" TEXT,
    "dueDate" TIMESTAMP(3),
    "status" "AccountantRequestStatus" NOT NULL DEFAULT 'OPEN',
    "legalEntityId" TEXT,
    "brandId" TEXT,
    "relatedRecordType" TEXT,
    "relatedRecordId" TEXT,
    "accountantAccessId" TEXT,
    "resolution" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountantRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountantRequestMessage" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "authorType" TEXT NOT NULL,
    "accountantAccessId" TEXT,
    "body" TEXT NOT NULL,
    "statusChange" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountantRequestMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountingExportPackage" (
    "id" TEXT NOT NULL,
    "legalEntityId" TEXT,
    "brandId" TEXT,
    "taxYear" INTEGER,
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "categories" JSONB,
    "storageKey" TEXT,
    "manifest" JSONB NOT NULL,
    "fileName" TEXT NOT NULL,
    "sizeBytes" INTEGER,
    "generatedBy" TEXT NOT NULL,
    "generatedByAccountantId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountingExportPackage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LegalEntity_formationStatus_idx" ON "LegalEntity"("formationStatus");

-- CreateIndex
CREATE INDEX "LegalEntity_proposedName_idx" ON "LegalEntity"("proposedName");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessBrand_slug_key" ON "BusinessBrand"("slug");

-- CreateIndex
CREATE INDEX "BusinessBrand_name_idx" ON "BusinessBrand"("name");

-- CreateIndex
CREATE INDEX "BusinessBrandAssignment_brandId_effectiveTo_idx" ON "BusinessBrandAssignment"("brandId", "effectiveTo");

-- CreateIndex
CREATE INDEX "BusinessBrandAssignment_legalEntityId_idx" ON "BusinessBrandAssignment"("legalEntityId");

-- CreateIndex
CREATE INDEX "BusinessOwner_legalEntityId_idx" ON "BusinessOwner"("legalEntityId");

-- CreateIndex
CREATE INDEX "RegisteredAgent_legalEntityId_idx" ON "RegisteredAgent"("legalEntityId");

-- CreateIndex
CREATE INDEX "BusinessAddress_legalEntityId_idx" ON "BusinessAddress"("legalEntityId");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessTaxProfile_legalEntityId_key" ON "BusinessTaxProfile"("legalEntityId");

-- CreateIndex
CREATE INDEX "BusinessProfileChange_legalEntityId_createdAt_idx" ON "BusinessProfileChange"("legalEntityId", "createdAt");

-- CreateIndex
CREATE INDEX "BusinessProfileChange_brandId_createdAt_idx" ON "BusinessProfileChange"("brandId", "createdAt");

-- CreateIndex
CREATE INDEX "FormationChecklistItem_legalEntityId_sortOrder_idx" ON "FormationChecklistItem"("legalEntityId", "sortOrder");

-- CreateIndex
CREATE INDEX "FormationChecklistItem_brandId_idx" ON "FormationChecklistItem"("brandId");

-- CreateIndex
CREATE INDEX "BusinessRegistration_legalEntityId_status_idx" ON "BusinessRegistration"("legalEntityId", "status");

-- CreateIndex
CREATE INDEX "BusinessRegistration_jurisdiction_idx" ON "BusinessRegistration"("jurisdiction");

-- CreateIndex
CREATE INDEX "BusinessRegistration_renewalDeadline_idx" ON "BusinessRegistration"("renewalDeadline");

-- CreateIndex
CREATE INDEX "BusinessRegistration_status_idx" ON "BusinessRegistration"("status");

-- CreateIndex
CREATE INDEX "BusinessRegistrationStatusEvent_registrationId_createdAt_idx" ON "BusinessRegistrationStatusEvent"("registrationId", "createdAt");

-- CreateIndex
CREATE INDEX "FinancialAccount_legalEntityId_idx" ON "FinancialAccount"("legalEntityId");

-- CreateIndex
CREATE INDEX "FinancialAccount_brandId_idx" ON "FinancialAccount"("brandId");

-- CreateIndex
CREATE INDEX "FinancialAccount_status_idx" ON "FinancialAccount"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseCategory_name_key" ON "ExpenseCategory"("name");

-- CreateIndex
CREATE INDEX "ExpenseCategory_isActive_sortOrder_idx" ON "ExpenseCategory"("isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "AccountingTransaction_transactionDate_idx" ON "AccountingTransaction"("transactionDate");

-- CreateIndex
CREATE INDEX "AccountingTransaction_legalEntityId_transactionDate_idx" ON "AccountingTransaction"("legalEntityId", "transactionDate");

-- CreateIndex
CREATE INDEX "AccountingTransaction_brandId_transactionDate_idx" ON "AccountingTransaction"("brandId", "transactionDate");

-- CreateIndex
CREATE INDEX "AccountingTransaction_type_idx" ON "AccountingTransaction"("type");

-- CreateIndex
CREATE INDEX "AccountingTransaction_reviewStatus_idx" ON "AccountingTransaction"("reviewStatus");

-- CreateIndex
CREATE INDEX "AccountingTransaction_reconciliationStatus_idx" ON "AccountingTransaction"("reconciliationStatus");

-- CreateIndex
CREATE INDEX "AccountingTransaction_ownershipContext_idx" ON "AccountingTransaction"("ownershipContext");

-- CreateIndex
CREATE INDEX "AccountingTransaction_invoiceId_idx" ON "AccountingTransaction"("invoiceId");

-- CreateIndex
CREATE INDEX "AccountingTransaction_paymentId_idx" ON "AccountingTransaction"("paymentId");

-- CreateIndex
CREATE INDEX "AccountingTransaction_expenseId_idx" ON "AccountingTransaction"("expenseId");

-- CreateIndex
CREATE UNIQUE INDEX "AccountingTransaction_financialAccountId_importFingerprint_key" ON "AccountingTransaction"("financialAccountId", "importFingerprint");

-- CreateIndex
CREATE INDEX "TransactionImportBatch_fileHash_idx" ON "TransactionImportBatch"("fileHash");

-- CreateIndex
CREATE INDEX "TransactionImportBatch_status_idx" ON "TransactionImportBatch"("status");

-- CreateIndex
CREATE INDEX "TransactionImportBatch_financialAccountId_idx" ON "TransactionImportBatch"("financialAccountId");

-- CreateIndex
CREATE INDEX "TransactionImportRow_fingerprint_idx" ON "TransactionImportRow"("fingerprint");

-- CreateIndex
CREATE UNIQUE INDEX "TransactionImportRow_batchId_rowNumber_key" ON "TransactionImportRow"("batchId", "rowNumber");

-- CreateIndex
CREATE INDEX "BusinessAsset_legalEntityId_idx" ON "BusinessAsset"("legalEntityId");

-- CreateIndex
CREATE INDEX "BusinessAsset_brandId_idx" ON "BusinessAsset"("brandId");

-- CreateIndex
CREATE INDEX "BusinessAsset_assetType_idx" ON "BusinessAsset"("assetType");

-- CreateIndex
CREATE INDEX "BusinessDocument_legalEntityId_category_idx" ON "BusinessDocument"("legalEntityId", "category");

-- CreateIndex
CREATE INDEX "BusinessDocument_brandId_idx" ON "BusinessDocument"("brandId");

-- CreateIndex
CREATE INDEX "BusinessDocument_taxYear_idx" ON "BusinessDocument"("taxYear");

-- CreateIndex
CREATE INDEX "BusinessDocument_title_idx" ON "BusinessDocument"("title");

-- CreateIndex
CREATE INDEX "BusinessDocument_storageStatus_idx" ON "BusinessDocument"("storageStatus");

-- CreateIndex
CREATE INDEX "BusinessDocument_transactionId_idx" ON "BusinessDocument"("transactionId");

-- CreateIndex
CREATE INDEX "BusinessDocument_registrationId_idx" ON "BusinessDocument"("registrationId");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessDocument_storageKey_key" ON "BusinessDocument"("storageKey");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessDocumentVersion_documentId_version_key" ON "BusinessDocumentVersion"("documentId", "version");

-- CreateIndex
CREATE INDEX "BusinessDocumentAccessLog_documentId_createdAt_idx" ON "BusinessDocumentAccessLog"("documentId", "createdAt");

-- CreateIndex
CREATE INDEX "TaxYearWorkspace_taxYear_idx" ON "TaxYearWorkspace"("taxYear");

-- CreateIndex
CREATE INDEX "TaxYearWorkspace_status_idx" ON "TaxYearWorkspace"("status");

-- CreateIndex
CREATE UNIQUE INDEX "TaxYearWorkspace_legalEntityId_taxYear_key" ON "TaxYearWorkspace"("legalEntityId", "taxYear");

-- CreateIndex
CREATE INDEX "ComplianceObligation_dueDate_idx" ON "ComplianceObligation"("dueDate");

-- CreateIndex
CREATE INDEX "ComplianceObligation_status_idx" ON "ComplianceObligation"("status");

-- CreateIndex
CREATE INDEX "ComplianceObligation_legalEntityId_idx" ON "ComplianceObligation"("legalEntityId");

-- CreateIndex
CREATE INDEX "AccountantEntityGrant_accountantAccessId_idx" ON "AccountantEntityGrant"("accountantAccessId");

-- CreateIndex
CREATE INDEX "AccountantEntityGrant_legalEntityId_idx" ON "AccountantEntityGrant"("legalEntityId");

-- CreateIndex
CREATE INDEX "AccountantEntityGrant_brandId_idx" ON "AccountantEntityGrant"("brandId");

-- CreateIndex
CREATE UNIQUE INDEX "AccountantInvitation_tokenHash_key" ON "AccountantInvitation"("tokenHash");

-- CreateIndex
CREATE INDEX "AccountantInvitation_email_idx" ON "AccountantInvitation"("email");

-- CreateIndex
CREATE INDEX "AccountantInvitation_expiresAt_idx" ON "AccountantInvitation"("expiresAt");

-- CreateIndex
CREATE INDEX "AccountantRequest_status_idx" ON "AccountantRequest"("status");

-- CreateIndex
CREATE INDEX "AccountantRequest_legalEntityId_idx" ON "AccountantRequest"("legalEntityId");

-- CreateIndex
CREATE INDEX "AccountantRequest_accountantAccessId_idx" ON "AccountantRequest"("accountantAccessId");

-- CreateIndex
CREATE INDEX "AccountantRequestMessage_requestId_createdAt_idx" ON "AccountantRequestMessage"("requestId", "createdAt");

-- CreateIndex
CREATE INDEX "AccountingExportPackage_legalEntityId_idx" ON "AccountingExportPackage"("legalEntityId");

-- CreateIndex
CREATE INDEX "AccountingExportPackage_createdAt_idx" ON "AccountingExportPackage"("createdAt");

-- CreateIndex
CREATE INDEX "AccountingExportPackage_expiresAt_idx" ON "AccountingExportPackage"("expiresAt");

-- CreateIndex
CREATE INDEX "StudioPayment_legalEntityId_idx" ON "StudioPayment"("legalEntityId");

-- CreateIndex
CREATE INDEX "StudioPayment_businessBrandId_idx" ON "StudioPayment"("businessBrandId");

-- CreateIndex
CREATE INDEX "StudioInvoice_legalEntityId_idx" ON "StudioInvoice"("legalEntityId");

-- CreateIndex
CREATE INDEX "StudioInvoice_businessBrandId_idx" ON "StudioInvoice"("businessBrandId");

-- CreateIndex
CREATE INDEX "StudioExpense_legalEntityId_idx" ON "StudioExpense"("legalEntityId");

-- CreateIndex
CREATE INDEX "StudioExpense_businessBrandId_idx" ON "StudioExpense"("businessBrandId");

-- CreateIndex
CREATE INDEX "AccountingLedgerAdjustment_legalEntityId_idx" ON "AccountingLedgerAdjustment"("legalEntityId");

-- CreateIndex
CREATE INDEX "AccountingLedgerAdjustment_businessBrandId_idx" ON "AccountingLedgerAdjustment"("businessBrandId");

-- CreateIndex
CREATE INDEX "AccountingReceipt_legalEntityId_idx" ON "AccountingReceipt"("legalEntityId");

-- CreateIndex
CREATE INDEX "AccountingDocument_legalEntityId_idx" ON "AccountingDocument"("legalEntityId");

-- AddForeignKey
ALTER TABLE "StudioPayment" ADD CONSTRAINT "StudioPayment_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioPayment" ADD CONSTRAINT "StudioPayment_businessBrandId_fkey" FOREIGN KEY ("businessBrandId") REFERENCES "BusinessBrand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioInvoice" ADD CONSTRAINT "StudioInvoice_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioInvoice" ADD CONSTRAINT "StudioInvoice_businessBrandId_fkey" FOREIGN KEY ("businessBrandId") REFERENCES "BusinessBrand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioExpense" ADD CONSTRAINT "StudioExpense_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioExpense" ADD CONSTRAINT "StudioExpense_businessBrandId_fkey" FOREIGN KEY ("businessBrandId") REFERENCES "BusinessBrand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingLedgerAdjustment" ADD CONSTRAINT "AccountingLedgerAdjustment_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingLedgerAdjustment" ADD CONSTRAINT "AccountingLedgerAdjustment_businessBrandId_fkey" FOREIGN KEY ("businessBrandId") REFERENCES "BusinessBrand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingReceipt" ADD CONSTRAINT "AccountingReceipt_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingReceipt" ADD CONSTRAINT "AccountingReceipt_businessBrandId_fkey" FOREIGN KEY ("businessBrandId") REFERENCES "BusinessBrand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingDocument" ADD CONSTRAINT "AccountingDocument_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingDocument" ADD CONSTRAINT "AccountingDocument_businessBrandId_fkey" FOREIGN KEY ("businessBrandId") REFERENCES "BusinessBrand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessBrandAssignment" ADD CONSTRAINT "BusinessBrandAssignment_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BusinessBrand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessBrandAssignment" ADD CONSTRAINT "BusinessBrandAssignment_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessOwner" ADD CONSTRAINT "BusinessOwner_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegisteredAgent" ADD CONSTRAINT "RegisteredAgent_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessAddress" ADD CONSTRAINT "BusinessAddress_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessTaxProfile" ADD CONSTRAINT "BusinessTaxProfile_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessProfileChange" ADD CONSTRAINT "BusinessProfileChange_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FormationChecklistItem" ADD CONSTRAINT "FormationChecklistItem_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FormationChecklistItem" ADD CONSTRAINT "FormationChecklistItem_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BusinessBrand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessRegistration" ADD CONSTRAINT "BusinessRegistration_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessRegistration" ADD CONSTRAINT "BusinessRegistration_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BusinessBrand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessRegistrationStatusEvent" ADD CONSTRAINT "BusinessRegistrationStatusEvent_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "BusinessRegistration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialAccount" ADD CONSTRAINT "FinancialAccount_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialAccount" ADD CONSTRAINT "FinancialAccount_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BusinessBrand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingTransaction" ADD CONSTRAINT "AccountingTransaction_financialAccountId_fkey" FOREIGN KEY ("financialAccountId") REFERENCES "FinancialAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingTransaction" ADD CONSTRAINT "AccountingTransaction_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingTransaction" ADD CONSTRAINT "AccountingTransaction_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BusinessBrand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingTransaction" ADD CONSTRAINT "AccountingTransaction_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ExpenseCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingTransaction" ADD CONSTRAINT "AccountingTransaction_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "StudioInvoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingTransaction" ADD CONSTRAINT "AccountingTransaction_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "StudioPayment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingTransaction" ADD CONSTRAINT "AccountingTransaction_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "StudioExpense"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingTransaction" ADD CONSTRAINT "AccountingTransaction_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "TransactionImportBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransactionImportBatch" ADD CONSTRAINT "TransactionImportBatch_financialAccountId_fkey" FOREIGN KEY ("financialAccountId") REFERENCES "FinancialAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransactionImportBatch" ADD CONSTRAINT "TransactionImportBatch_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransactionImportBatch" ADD CONSTRAINT "TransactionImportBatch_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BusinessBrand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransactionImportRow" ADD CONSTRAINT "TransactionImportRow_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "TransactionImportBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessAsset" ADD CONSTRAINT "BusinessAsset_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BusinessBrand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessAsset" ADD CONSTRAINT "BusinessAsset_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessAsset" ADD CONSTRAINT "BusinessAsset_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ExpenseCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessAsset" ADD CONSTRAINT "BusinessAsset_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "AccountingTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessDocument" ADD CONSTRAINT "BusinessDocument_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessDocument" ADD CONSTRAINT "BusinessDocument_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BusinessBrand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessDocument" ADD CONSTRAINT "BusinessDocument_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "AccountingTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessDocument" ADD CONSTRAINT "BusinessDocument_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "BusinessRegistration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessDocument" ADD CONSTRAINT "BusinessDocument_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "BusinessAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessDocument" ADD CONSTRAINT "BusinessDocument_financialAccountId_fkey" FOREIGN KEY ("financialAccountId") REFERENCES "FinancialAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessDocument" ADD CONSTRAINT "BusinessDocument_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "AccountantRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessDocumentVersion" ADD CONSTRAINT "BusinessDocumentVersion_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "BusinessDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessDocumentAccessLog" ADD CONSTRAINT "BusinessDocumentAccessLog_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "BusinessDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaxYearWorkspace" ADD CONSTRAINT "TaxYearWorkspace_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplianceObligation" ADD CONSTRAINT "ComplianceObligation_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplianceObligation" ADD CONSTRAINT "ComplianceObligation_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BusinessBrand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountantEntityGrant" ADD CONSTRAINT "AccountantEntityGrant_accountantAccessId_fkey" FOREIGN KEY ("accountantAccessId") REFERENCES "AccountantAccess"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountantEntityGrant" ADD CONSTRAINT "AccountantEntityGrant_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountantEntityGrant" ADD CONSTRAINT "AccountantEntityGrant_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BusinessBrand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountantInvitation" ADD CONSTRAINT "AccountantInvitation_accountantAccessId_fkey" FOREIGN KEY ("accountantAccessId") REFERENCES "AccountantAccess"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountantRequest" ADD CONSTRAINT "AccountantRequest_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountantRequest" ADD CONSTRAINT "AccountantRequest_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BusinessBrand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountantRequest" ADD CONSTRAINT "AccountantRequest_accountantAccessId_fkey" FOREIGN KEY ("accountantAccessId") REFERENCES "AccountantAccess"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountantRequestMessage" ADD CONSTRAINT "AccountantRequestMessage_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "AccountantRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountantRequestMessage" ADD CONSTRAINT "AccountantRequestMessage_accountantAccessId_fkey" FOREIGN KEY ("accountantAccessId") REFERENCES "AccountantAccess"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingExportPackage" ADD CONSTRAINT "AccountingExportPackage_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "LegalEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingExportPackage" ADD CONSTRAINT "AccountingExportPackage_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BusinessBrand"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Sensitive-table RLS, following 20260908180000_sensitive_table_rls.
DO $$
DECLARE
  t text;
  app_role text := current_user;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'LegalEntity',
    'BusinessBrand',
    'BusinessBrandAssignment',
    'BusinessOwner',
    'RegisteredAgent',
    'BusinessAddress',
    'BusinessTaxProfile',
    'BusinessProfileChange',
    'FormationChecklistItem',
    'BusinessRegistration',
    'BusinessRegistrationStatusEvent',
    'FinancialAccount',
    'ExpenseCategory',
    'AccountingTransaction',
    'TransactionImportBatch',
    'TransactionImportRow',
    'BusinessAsset',
    'BusinessDocument',
    'BusinessDocumentVersion',
    'BusinessDocumentAccessLog',
    'TaxYearWorkspace',
    'ComplianceObligation',
    'AccountantEntityGrant',
    'AccountantInvitation',
    'AccountantRequest',
    'AccountantRequestMessage',
    'AccountingExportPackage'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS app_all ON %I', t);
    EXECUTE format(
      'CREATE POLICY app_all ON %I FOR ALL TO %I USING (true) WITH CHECK (true)',
      t,
      app_role
    );
  END LOOP;
END $$;
