# Day 12 test results

**DB target:** studio-os-dev `ep-snowy-smoke-awnivpd8`

| Suite | Day 11 | Day 12 |
| --- | --- | --- |
| Unit `test:studio-os` | 114 | **114 passed** |
| DB `test:studio-os:db` | 22 / 5 skip | **22 passed / 5 skipped** |
| ESLint | — | **0 errors**, 92 warnings |
| `tsc --noEmit` (clean WS) | blocked | Studio OS clean; **20 pre-existing** non–Studio OS errors |
| `next build` (clean WS) | — | **Pass** |
| Browser SO-001 | Blocked | Auth state generator OK; **journey not executed** |
| Staging smoke | — | Local built app: `/contact` 200; health fixed in proxy (rebuild) |

Skipped DB tests remain environment guards — not counted as pass.
