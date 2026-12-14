/** A minor-unit DZD amount as copy, as the desktop writes it: 400000 is "4,000 DZD". */
export function formatDzd(amountMinor: number): string {
  const major = amountMinor / 100;
  const formatted = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
    minimumFractionDigits: Number.isInteger(major) ? 0 : 2,
  }).format(major);
  return `${formatted} DZD`;
}
