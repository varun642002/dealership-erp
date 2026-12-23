import { rupeesPlain, toCsv } from "@/lib/accounts/csv";

export { rupeesPlain, toCsv };

export type CsvRow = (string | number | null | undefined)[];

/** Several titled blocks in one file, separated by a blank row. All text cells go through the formula-injection guard in toCsv. */
export function sectionsCsv(sections: { title: string; header: string[]; rows: CsvRow[] }[], meta: CsvRow[] = []): string {
  const rows: CsvRow[] = [...meta];
  if (meta.length) rows.push([]);
  sections.forEach((s, i) => {
    if (i > 0) rows.push([]);
    rows.push([s.title], s.header, ...s.rows);
  });
  return toCsv(rows);
}

export function csvResponse(csv: string, filename: string): Response {
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

/** Paise -> rupees as a number (numbers are never formula-prefixed, so negatives stay numeric in spreadsheets). */
export function rs(paise: number): number {
  return Math.round(paise) / 100;
}
