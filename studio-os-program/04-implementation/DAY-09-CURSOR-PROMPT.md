# DAY-09 CURSOR EXECUTION PROMPT — Systems Integration & Business Automation

**Project:** FDE-SO-001  
**Status:** ACTIVE IMPLEMENTATION SPEC (supersedes prior stub)  
**Depends on:** Day 8 (`DAY-08-IMPLEMENTATION-REPORT.md`)

## Objective

Event-driven automation on Studio OS: transactional outbox (`DomainOutbox`), `StudioAutomationRun`, mock email/webhook/n8n adapters, follow-up scanner, admin control center. No live customer email/SMS/calendar/n8n activation.

## Reuse

- `DomainOutbox` + `OutboxStatus` (Day 3 ADR-005)  
- `StudioNotification` activity (ADR-011)  
- `lib/api/automation-auth.ts` bearer patterns  

## Hard constraints

studio-os-dev only · mock/disabled external adapters by default · no production writes · no Day 10 · no commit/push/deploy  

## Completion statuses

1. Internal events · 2. Automation engine · 3. DB · 4. Internal notifications · 5. Mock email · 6. Local webhook · 7. Live n8n (blocked) · 8. Live email (blocked) · 9. Browser (likely blocked)
