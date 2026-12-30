# Financial integrity hardening — Day 11

## Rules

1. Monetary math uses Prisma `Decimal` / finance helpers — not IEEE floats for balances.  
2. **TEST** invoices (notes/instructions markers) are never labeled as collected business revenue.  
3. Partial scans must expose `completeness.truncated` — never silent omission.  
4. Dashboard paid aggregates exclude TEST (`isTest: false | null` filter).

## Scan limit

Default scan **5000** invoices for note-based TEST classification.  
`computeFinanceAnalytics` returns:

```ts
completeness: { scannedRows, scanLimit, truncated, note }
```

When truncated, notes begin with `INCOMPLETE:…`.

## Verification

- Unit: truncated scan flagged (`day11.reliability.test.ts`)  
- Day 10 synthetic TEST classification tests retained  
- Admin studio analytics demonstration labeling retained

## Remaining

Prefer SQL-side `isTest` column long-term to avoid scan classification. Not introduced as a feature module on Day 11.
