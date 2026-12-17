# Analytics query benchmark

**Environment:** studio-os-dev · synthetic-heavy dataset · not production scale

| Operation | Notes |
| --- | --- |
| Executive bundle | Parallel Prisma aggregates/groupBy; typically low hundreds of ms on current volume |
| Finance scan | Loads up to 5k invoice rows for TEST classification (bounded) |
| Data quality | Mix of counts + one raw orphan-gallery SQL |

No new indexes added Day 10 (existing status/date indexes sufficient for current volume). Materialized views / warehouse not introduced.
