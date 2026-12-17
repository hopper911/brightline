# Architecture evidence (Day 2)

| ID | Artifact | Path | Claim |
| --- | --- | --- | --- |
| AE-01 | Target architecture | `03-architecture/target-architecture.md` | Modular monolith + 7 layers |
| AE-02 | Module boundaries | `03-architecture/module-boundaries.md` | 10 domains defined |
| AE-03 | Dependency DAG | `03-architecture/module-dependency-matrix.md` | Acyclic |
| AE-04 | Data model | `03-architecture/canonical-data-model.md` | Studio* SoT |
| AE-05 | Proposed Prisma | `03-architecture/proposed-schema.prisma.txt` | Additive only |
| AE-06 | Workflow | `03-architecture/business-workflow.md` | SO-001 path |
| AE-07 | Events | `03-architecture/event-catalog.md` | Outbox pattern |
| AE-08 | AI oversight | `03-architecture/ai-architecture.md` | Human gate |
| AE-09 | DAM | `03-architecture/asset-pipeline.md` | Local process + R2 |
| AE-10 | Security matrix | `03-architecture/security-architecture.md` | Roles + trust boundaries |
| AE-11 | ADRs | `03-architecture/decisions/ADR-*.md` | 10 proposed decisions |
| AE-12 | Day 3 prompt | `04-implementation/DAY-03-CURSOR-PROMPT.md` | Ready when approved |

**Not claimed:** production deployment of this architecture; measured business ROI; live SO-001 pass.

**SVG diagrams:** Blocked — `mmdc` unavailable; Mermaid is source of truth.
