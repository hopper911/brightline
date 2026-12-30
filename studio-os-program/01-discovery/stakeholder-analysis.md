# Stakeholder analysis

| Stakeholder | Role | Primary surfaces | Interests | Risks if ignored |
| --- | --- | --- | --- | --- |
| Photographer / owner (Kiril) | Decision maker, producer, admin | `/admin`, `/studio`, Lightroom, email | Speed, reliability, brand quality | Dual systems increase admin hours |
| Clients (commercial) | Buyers / approvers | `/client`, package tokens, email | Easy review, secure delivery | Friction → slow approvals |
| Accountant / bookkeeper | Financial ops | `/accountant` | Accurate invoices/payments, audit trail | Incorrect permissions or missing Stripe sync |
| MiroTech FDE / engineering | Implement Studio OS | Repo, docs, CI | Clear SoT, testable modules | Building on wrong dual model |
| Website visitors / leads | Prospects | Public site, contact | Fast response, clear services | Lead leakage |
| Automation (n8n) | System actor | Bearer `/api/projects` | Stable contracts | Secret rotation / schema drift |
| Media CDN consumers | Public/media | R2 public URLs | Asset availability | Broken keys after reorg |

## RACI (proposed for Studio OS — Assumption)

| Activity | Owner | Engineer | Accountant | Client |
| --- | --- | --- | --- | --- |
| Lead response | A/R | C | I | I |
| Project status | A/R | C | I | C |
| Asset ingest | A/R | C | I | I |
| Gallery approval | C | C | I | A/R |
| Invoice issue | A | C | R | I |
| Payment confirm | I | C | A/R | I |
| Publish case study | A/R | C | I | C (optional) |
