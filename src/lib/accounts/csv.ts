/** CSV helpers. Cells starting with = + - @ are prefixed with a quote so spreadsheets do not evaluate them. */
export function csvCell(value: string | number | null | undefined): string {
  let s = value == null ? "" : String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** Paise -> plain rupee string with 2 decimals (no symbol, no grouping) for spreadsheets. */
export function rupeesPlain(paise: number): string {
  return (paise / 100).toFixed(2);
}
