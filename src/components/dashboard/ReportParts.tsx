import { Download } from "lucide-react";
import { Button, Card, CardHeader, EmptyRow, FormField, Input, Table, TBody, TD, TH, THead, TR, buttonClass } from "@/components/ui";
import { rangeQuery, type DateRange } from "@/lib/dashboard/range";

export function RangeFilter({ range, exportBase, id }: { range: DateRange; exportBase: string; id: string }) {
  return (
    <form className="mb-5 flex flex-wrap items-end gap-3" role="search" method="get">
      <FormField label="From" htmlFor={`${id}-from`}>
        <Input id={`${id}-from`} type="date" name="from" defaultValue={range.from} className="w-44" />
      </FormField>
      <FormField label="To" htmlFor={`${id}-to`}>
        <Input id={`${id}-to`} type="date" name="to" defaultValue={range.to} className="w-44" />
      </FormField>
      <Button type="submit" variant="secondary">
        Apply
      </Button>
      <a href={`${exportBase}?${rangeQuery(range)}`} className={buttonClass("secondary")}>
        <Download size={16} /> Export CSV
      </a>
    </form>
  );
}

export type Col = { header: string; right?: boolean };

/** Small report table card. `rows` cells are pre-formatted nodes; the last row may be a totals row via `foot`. */
export function ReportTable({
  title,
  cols,
  rows,
  foot,
  empty = "No data in this period.",
  className,
}: {
  title: string;
  cols: Col[];
  rows: React.ReactNode[][];
  foot?: React.ReactNode[];
  empty?: string;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader title={title} />
      <Table>
        <THead>
          <TR className="hover:bg-transparent">
            {cols.map((c) => (
              <TH key={c.header} className={c.right ? "text-right" : undefined}>
                {c.header}
              </TH>
            ))}
          </TR>
        </THead>
        <TBody>
          {rows.length === 0 && <EmptyRow cols={cols.length}>{empty}</EmptyRow>}
          {rows.map((r, i) => (
            <TR key={i}>
              {r.map((cell, j) => (
                <TD key={j} className={cols[j]?.right ? "text-right tabular-nums" : undefined}>
                  {cell}
                </TD>
              ))}
            </TR>
          ))}
          {foot && rows.length > 0 && (
            <TR className="bg-stone-50 font-semibold">
              {foot.map((cell, j) => (
                <TD key={j} className={cols[j]?.right ? "text-right tabular-nums" : undefined}>
                  {cell}
                </TD>
              ))}
            </TR>
          )}
        </TBody>
      </Table>
    </Card>
  );
}
