import { formatINR } from "@/lib/money";

/** Paise -> compact INR: 12.5 Cr / 3.4 L / 12,500. */
export function compactINR(paise: number | null | undefined): string {
  const rupees = (paise ?? 0) / 100;
  const abs = Math.abs(rupees);
  const sign = rupees < 0 ? "-" : "";
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
  return formatINR(Math.round(rupees) * 100).replace(/\.00$/, "");
}

/** Paise -> lakh rupees (for chart axes). */
export function toLakh(paise: number): number {
  return Math.round(paise / 1e5) / 100;
}

export function pctChange(curr: number, prev: number): number | null {
  if (prev <= 0) return null;
  return ((curr - prev) / prev) * 100;
}

export function movingAverage(values: number[], window = 3): number[] {
  return values.map((_, i) => {
    const slice = values.slice(Math.max(0, i - window + 1), i + 1);
    return slice.reduce((a, b) => a + b, 0) / slice.length;
  });
}
