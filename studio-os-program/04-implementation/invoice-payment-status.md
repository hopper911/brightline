# Invoice & payment status (Day 7)

**Module:** `brightline/lib/modules/finance/`  
**Wraps:** `lib/studio/invoicing.ts` (`generateInvoiceFromProject`, Decimal recalculation)

## Day 7 path

1. Create **DRAFT** invoice from StudioProject/client  
2. Optional status flip to `SENT` labeled **TEST — NOT PAYABLE** (`assertInvoiceTransition`)  
3. PDF written under local `studio-os/dev/invoices/…` (never production Spaces)  
4. **No** Stripe checkout/webhooks  

## Money

`invoiceBalanceMath` uses Prisma `Decimal` for total / paid / balance.
