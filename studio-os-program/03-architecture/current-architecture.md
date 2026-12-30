# Current system architecture

## Narrative

Bright Line today is a **modular monolith** (Next.js + Prisma + Neon) with **sidecar automation** (local Lightroom watcher, Google Sheet, Airtable + n8n) and a **non-canonical Desktop Studio OS UI** (Next 15).

Two operational tracks join at R2:

1. **Media ingest** — disk → watcher → Sharp → R2 + Sheet (+ optional Neon media upsert).
2. **Studio publishing** — Airtable → n8n → Bearer `/api/projects/*` → Neon `StudioProject` → public Work.

Private portals (`/admin`, `/studio`, `/accountant`, `/client`) share the same deployable.

## Diagram 1 — current system architecture

```mermaid
flowchart TB
  subgraph clients [Actors]
    Owner[Owner_Admin]
    ClientUser[Client]
    Accountant[Accountant]
    Visitor[Visitor]
  end

  subgraph monolith [Nextjs_Monolith_Vercel]
    Public[Public_Site]
    Admin[Admin_Mission_Control]
    Studio[Studio_CMS_Ops]
    AcctUI[Accountant_Portal]
    ClientUI[Client_Portal]
    API[Route_Handlers]
  end

  subgraph data [Data_plane]
    Neon[(Neon_87_models)]
    R2[(R2_Vaults)]
  end

  subgraph sidecars [Sidecars]
    LR[Lightroom]
    Watch[tools_watcher]
    Sheet[(Google_Sheet)]
    AT[(Airtable)]
    N8N[n8n]
  end

  Visitor --> Public
  Owner --> Admin
  Owner --> Studio
  Accountant --> AcctUI
  ClientUser --> ClientUI
  Admin --> API
  Studio --> API
  AcctUI --> API
  ClientUI --> API
  Public --> API
  API --> Neon
  API --> R2
  LR --> Watch --> R2
  Watch --> Sheet
  AT <--> N8N --> API
```

## Constraints observed

- Dual SoT (Airtable vs Neon) and dual domain models (legacy vs Studio*).
- Platform multi-tenant layer partially introduced alongside legacy admin auth.
- Vercel Hobby transfer limits for media-heavy serverless paths.
