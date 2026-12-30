# Deployment architecture

```mermaid
flowchart TB
  Dev[Developer]
  GH[GitHub_brightline]
  GHA[GitHub_Actions_CI]
  Migrate[prod_migrate_manual]
  Vercel[Vercel_project_brightline]
  Neon[(Neon)]
  R2[(R2)]
  Laptop[Ops_laptop_watcher]
  Dev --> GH
  GH --> GHA
  GHA -->|lint_typecheck_vitest_e2e| GH
  GH --> Vercel
  Migrate -->|gated| Neon
  Vercel --> Neon
  Vercel --> R2
  Laptop --> R2
```

## Rules

- **CI** must not mutate production.  
- **Deploy** builds and releases app; **migrations** are a separate approved action (ADR-009 / BL-P0-001).  
- Desktop `studio-os` Vercel project: freeze — do not dual-deploy features.  
- Prefer direct R2 from tools for bulk; avoid serverless byte copy (Hobby).  

## SVG export

`mmdc` not on PATH Day 2 → **Blocked**; Mermaid in markdown is canonical for portfolio until renderer available without new installs.
