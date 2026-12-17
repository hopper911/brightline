# Website case study content specification — Studio OS

**Do not publish or deploy.** Content for MiroTech Solutions portfolio.

---

## Hero

**Title:** Studio OS  
**Subtitle:** An integrated operating system for commercial photography.  
**Descriptor:** Forward Deployed Engineering / Business Systems Modernization  
**Client line:** Bright Line Photography · NJ/NY metro  

## Section 01 — Overview

MiroTech partnered with Bright Line Photography to design and implement Studio OS—connecting inquiries, production, client collaboration, delivery, and financial administration inside the studio’s existing web platform.

## Section 02 — The challenge

Commercial photography runs on many handoffs. When intake, scheduling, files, approvals, and invoicing live in separate tools, teams re-enter data and lose a single source of truth. Bright Line needed an operating layer that matched real studio workflows without replacing the public brand site.

## Section 03 — The solution

Studio OS is a connected business system: CRM and qualification, project orchestration, digital asset handling, private client galleries, authorized delivery, TEST-ready invoicing, governed analytics, optional AI assistance under human review, and event-driven automation with durable reliability controls.

## Section 04 — System architecture

Modular services inside a Next.js monolith, PostgreSQL via Prisma, isolated development database, local image processing today with storage abstraction for future private object storage. *(Diagram: architecture package — distinguish implemented vs proposed.)*

## Section 05 — Core capabilities

CRM · Projects & tasks · Assets · Galleries & approvals · Delivery · Finance (TEST) · Mock AI + review · Automation · Analytics  

## Section 06 — Engineering depth

Transactional onboarding, checksum idempotency, authorization boundaries, webhook signature and replay protection, financial completeness metadata, structured logging, and health endpoints.

## Section 07 — Verification

114 unit tests · 22 database integration tests · successful production build in a clean workspace · local health checks. Browser end-to-end and hosted staging remain outstanding.

## Section 08 — Release status

Locally verified release candidate. Production systems unchanged. Production release is not authorized until version control, staging, storage isolation, and browser verification gates clear.

## Section 09 — Transferable expertise

Business systems modernization, workflow automation, applied AI with oversight, data integrity, and release engineering for operational software.

## Section 10 — Call to action

If your team coordinates complex service workflows across tools that do not talk to each other, talk with MiroTech about a Forward Deployed Engineering engagement tailored to your stack.

### Expandable technical appendix

Link to full technical case study (`02-technical-engineering-case-study.md`) and architecture index.
