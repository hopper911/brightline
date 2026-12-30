import { Prisma } from "@prisma/client";

export function invoiceBalanceMath(input: {
  total: Prisma.Decimal | string | number;
  amountPaid: Prisma.Decimal | string | number;
}) {
  const total = new Prisma.Decimal(input.total);
  const paid = new Prisma.Decimal(input.amountPaid);
  const balance = total.minus(paid);
  return {
    total: total.toFixed(2),
    amountPaid: paid.toFixed(2),
    balanceRemaining: (balance.gt(0) ? balance : new Prisma.Decimal(0)).toFixed(2),
  };
}
