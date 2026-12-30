# Day 7 — Regression report

| Check | Result |
| --- | --- |
| Unit suite | 74/74 |
| DB Day 5–7 | green on studio-os-dev |
| Production DB | untouched |
| Production Spaces | untouched (`STUDIO_OS_ALLOW_R2_INGEST` unset) |
| CSRF / MIME / truth locks | unchanged |
| Admin sidebar Lenis lock | unchanged |
| Google Sheet formulas | N/A (no sheet writes) |

No intentional regressions introduced in Day 3–6 modules beyond additive ProjectService prerequisite checks for late statuses.
