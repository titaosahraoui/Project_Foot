import type { Money } from "@footconnect/shared";

/** A DZD amount as copy: `{ amountMinor: 400000 }` is "4,000 DZD". Never a dollar sign. */
export function formatMoney(money: Money | { amountMinor: number; currency?: string }): string {
  const major = money.amountMinor / 100;
  const formatted = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
    minimumFractionDigits: Number.isInteger(major) ? 0 : 2,
  }).format(major);
  return `${formatted} DZD`;
}

/** A raw minor-unit amount as DZD copy: 400000 is "4,000 DZD". */
export function formatDzd(amountMinor: number): string {
  return formatMoney({ amountMinor, currency: "DZD" });
}
