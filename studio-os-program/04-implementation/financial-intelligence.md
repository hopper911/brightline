# Financial intelligence (Day 10)

## Distinctions

| Concept | Source | Label |
| --- | --- | --- |
| Estimated project value | `StudioProject.totalPrice` | Booked/estimated — not cash |
| Draft totals | DRAFT invoices | Pipeline invoicing |
| Issued TEST totals | SENT + TEST markers | Demonstration only |
| Business payments | `amountPaid` excluding TEST | Cash recorded (non-TEST) |
| Outstanding | balanceRemaining on open non-TEST | Receivables |
| Profit | — | **N/A** (no expenses) |

## TEST detection

`notes` / `paymentInstructions` containing `TEST — NOT PAYABLE` (or `\bTEST\b`).

Arithmetic via `Prisma.Decimal` (`invoiceBalanceMath`).
