# DAY-10 CURSOR EXECUTION PROMPT — Business Intelligence & Operational Analytics

**Project:** FDE-SO-001  
**Status:** ACTIVE IMPLEMENTATION SPEC  
**Depends on:** Day 9 (`DAY-09-IMPLEMENTATION-REPORT.md`)

## Objective

Database-backed Studio OS analytics: metric registry, CRM/project/asset/delivery/finance/AI/automation domains, data quality checks, admin dashboards, secured APIs, CSV exports. No fabricated revenue. TEST invoices and mock AI/automation remain labeled demonstration data.

## Hard constraints

studio-os-dev only · read-only analytics preferred · no production queries for confidential records · no live AI/n8n/email · no Day 11 · no commit/push/deploy

## Reuse

- `getLeadSummaryCounts`, `collectAutomationMetrics`, `invoiceBalanceMath`
- Existing `/admin/analytics` + `/admin` overview (extend, do not redesign)
- Prisma aggregates + bounded queries
