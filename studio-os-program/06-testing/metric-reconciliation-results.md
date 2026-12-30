# Metric reconciliation results

| Expectation | Independent calc | Observed |
| --- | --- | --- |
| 2/8 cohort → 25% | `cohortConversionRate(2,8)=0.25` | Unit PASS |
| 7/10 tasks → 70% | `safePercent(7,10)=0.7` | Unit PASS |
| Empty denom → N/A | `null` | Unit PASS |
| $2500 TEST not revenue | `isTestInvoice` + finance totals | DB PASS (`issuedTestTotal` ≥ 2500; business payments separate) |
| Mock AI ≠ live | provider counts | DB PASS (`liveCount=0`, `mockCount≥1`) |
| Client blocked | AUTHORIZATION | DB PASS |
