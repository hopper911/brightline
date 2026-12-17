# Shared validation contracts — Day 3

| Schema | Path | Boundary |
| --- | --- | --- |
| Email, money, pagination, ids | `lib/shared/contracts/common.ts` | Shared primitives |
| CreateLeadInput | `lib/shared/contracts/crm.ts` | External → domain |
| Project transition / create | `lib/shared/contracts/projects.ts` | External → domain |
| Client / asset / invoice inputs | `lib/shared/contracts/entities.ts` | Prepared for Day 4–7 |

Library: **Zod** (already installed).  
Tests: `crm.test.ts` covers valid lead, invalid email, invalid money.
