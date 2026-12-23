import { Receipt } from "lucide-react";
import { AddExpenseButton, DeleteExpenseButton } from "@/components/accounts/ExpenseControls";
import { Badge, Button, ButtonLink, EmptyRow, FilterBar, FilterChip, Input, PageHeader, ResultCount, SearchInput, StatCard, Table, TableCard, TBody, TD, TH, THead, TR } from "@/components/ui";
import { EXPENSE_CATEGORIES, expenseTotals, listExpenses } from "@/lib/accounts";
import { requirePerm } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { formatINR } from "@/lib/money";

export const metadata = { title: "Expenses" };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ month?: string; category?: string; q?: string }> }) {
  await requirePerm("expenses.manage");
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month : undefined;
  const filter = { month, category: sp.category, q: sp.q };
  const db = getDb();
  const rows = listExpenses(db, filter);
  const totals = expenseTotals(db, filter);
  const today = todayISO();
  const filtered = Boolean(month || sp.category || sp.q);
  const chipHref = (category?: string) => {
    const p = new URLSearchParams();
    if (month) p.set("month", month);
    if (sp.q) p.set("q", sp.q);
    if (category) p.set("category", category);
    const qs = p.toString();
    return qs ? `/accounts/expenses?${qs}` : "/accounts/expenses";
  };
  return (
    <>
      <PageHeader
        title="Expenses"
        description="Day-to-day running costs of the dealership: rent, salaries, power, transport, marketing."
        actions={<AddExpenseButton categories={[...EXPENSE_CATEGORIES]} today={today} />}
      />

      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label={month ? "Total for month" : filtered ? "Total (filtered)" : "Total (all time)"}
          value={formatINR(totals.total)}
          hint={`${totals.count} entr${totals.count === 1 ? "y" : "ies"}`}
          icon={<Receipt />}
          iconTone="earth"
        />
        {totals.byCategory.slice(0, 3).map((c) => (
          <StatCard key={c.category} label={c.category} value={formatINR(c.amount)} hint={totals.total > 0 ? `${Math.round((c.amount / totals.total) * 100)}% of total` : undefined} />
        ))}
      </div>

      <TableCard
        toolbar={
          <div className="space-y-3">
            <FilterBar>
              {sp.category && <input type="hidden" name="category" value={sp.category} />}
              <Input type="month" name="month" defaultValue={month ?? ""} aria-label="Month" className="w-44" />
              <SearchInput name="q" defaultValue={sp.q ?? ""} placeholder="Search notes" aria-label="Search notes" />
              <Button type="submit" variant="secondary">
                Filter
              </Button>
              {filtered && (
                <ButtonLink href="/accounts/expenses" variant="ghost">
                  Clear
                </ButtonLink>
              )}
              <ResultCount>{rows.length >= 500 ? "Latest 500 expenses" : `${rows.length} expense${rows.length === 1 ? "" : "s"}`}</ResultCount>
            </FilterBar>
            <div className="flex gap-2 overflow-x-auto pb-0.5" role="group" aria-label="Filter by category">
              <FilterChip href={chipHref()} active={!sp.category}>
                All categories
              </FilterChip>
              {EXPENSE_CATEGORIES.map((c) => (
                <FilterChip key={c} href={chipHref(c)} active={sp.category === c}>
                  {c}
                </FilterChip>
              ))}
            </div>
          </div>
        }
      >
        <Table>
          <THead>
            <TR>
              <TH>Date</TH>
              <TH>Category</TH>
              <TH>Note</TH>
              <TH>Mode</TH>
              <TH>Entered by</TH>
              <TH numeric>Amount</TH>
              <TH className="w-12" />
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 && (
              <EmptyRow
                cols={7}
                icon={<Receipt />}
                title={filtered ? "No expenses match these filters" : "No expenses recorded yet"}
                action={
                  filtered ? (
                    <ButtonLink href="/accounts/expenses" variant="secondary" size="sm">
                      Clear filters
                    </ButtonLink>
                  ) : undefined
                }
              >
                {filtered ? "Try another month or category." : "Use Add expense to record rent, salaries, power and other running costs."}
              </EmptyRow>
            )}
            {rows.map((e) => (
              <TR key={e.id}>
                <TD className="whitespace-nowrap">{formatDate(e.date)}</TD>
                <TD>
                  <Badge tone="earth" dot={false}>
                    {e.category}
                  </Badge>
                </TD>
                <TD className="max-w-xs truncate text-muted" title={e.note ?? undefined}>
                  {e.note ?? "-"}
                </TD>
                <TD className="uppercase text-muted">{e.mode}</TD>
                <TD className="text-muted">{e.user_name ?? "-"}</TD>
                <TD numeric className="font-medium">
                  {formatINR(e.amount)}
                </TD>
                <TD align="right">
                  <DeleteExpenseButton id={e.id} label={`${e.category}, ${formatINR(e.amount)}`} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </TableCard>
    </>
  );
}
