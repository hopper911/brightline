# Operational handoff guide — Studio OS (Day 12)

Synthetic / development only. No credentials in this document.

1. **Local startup:** from workspace root `npm run dev -w brightline` with `.env.development.local` pointing at studio-os-dev.  
2. **Env verification:** `npm run db:guard` / confirm host `ep-snowy-smoke-awnivpd8`.  
3. **DB safety:** never point scripts at `ep-icy-field-ahhobt3q`.  
4. **Synthetic admin:** use existing `ADMIN_ACCESS_CODE`; Playwright: `node scripts/studio-os-playwright-auth-state.mjs`.  
5. **CRM:** `/admin/studio-leads` — review, qualify, convert.  
6. **Onboarding:** conversion creates client, project, tasks, optional schedule.  
7. **Projects:** admin project pages + Studio OS collaboration panels.  
8. **Ingest:** local Lightroom export → `npm run studio-os:ingest` (CLI; not serverless).  
9. **Galleries:** create/publish from project collaboration UI.  
10. **Approvals:** client gallery session → select → approve revision.  
11. **Delivery:** local package publish + token download.  
12. **TEST invoices:** issue with TEST markers; never treat as revenue.  
13. **AI:** enable mock only; human review required; no auto-qualify.  
14. **Automation:** `npm run studio-os:automations` or admin process button (mock adapters).  
15. **Analytics:** `/admin/studio-analytics` — demonstration labels.  
16. **Health:** `GET /api/studio-os/health`; admin diagnostics under `/api/admin/studio-os/health`.  
17. **Troubleshooting:** check structured JSON logs; admin automation dead-letters.  
18. **Backup:** Neon snapshots; see backup runbook.  
19. **Disabled integrations:** leave live OpenAI/n8n/email/Stripe off until authorized.  
20. **Known limits:** no isolated cloud bucket; browser SO-001 incomplete; serverless has no persistent local disk for assets.

## MiroTech demo script

See `08-case-study/demonstration-script.md`.
