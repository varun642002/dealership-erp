import { AddExpenseButton, DeleteExpenseButton } from "@/components/accounts/ExpenseControls";
import { Badge, Button, ButtonLink, Card, CardHeader, EmptyRow, Input, PageHeader, Select, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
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
  return (
    <>
      <PageHeader
        title="Expenses"
        description="Day-to-day running costs of the dealership: rent, salaries, power, transport, marketing."
        actions={<AddExpenseButton categories={[...EXPENSE_CATEGORIES]} today={today} />}
      />
      <form className="mb-4 flex flex-wrap items-center gap-2" role="search">
        <Input type="month" name="month" defaultValue={month ?? ""} aria-label="Month" className="max-w-[11rem]" />
        <Select name="category" defaultValue={sp.category ?? ""} aria-label="Category" className="max-w-[13rem]">
          <option value="">All categories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
        <Input name="q" defaultValue={sp.q ?? ""} placeholder="Search notes" aria-label="Search notes" className="max-w-[14rem]" />
        <Button type="submit" variant="secondary">
          Filter
        </Button>
        {filtered && (
          <ButtonLink href="/accounts/expenses" variant="ghost">
            Clear
          </ButtonLink>
        )}
      </form>

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={month ? "Total for month" : filtered ? "Total (filtered)" : "Total (all time)"} value={formatINR(totals.total)} hint={`${totals.count} entries`} />
        {totals.byCategory.slice(0, 3).map((c) => (
          <StatCard key={c.category} label={c.category} value={formatINR(c.amount)} />
        ))}
      </div>

      <Card>
        <CardHeader title={rows.length >= 500 ? "Showing the latest 500 expenses" : `${rows.length} expense${rows.length === 1 ? "" : "s"}`} />
        <Table>
          <THead>
            <TR>
              <TH>Date</TH>
              <TH>Category</TH>
              <TH>Note</TH>
              <TH>Mode</TH>
              <TH>Entered by</TH>
              <TH className="text-right">Amount</TH>
              <TH />
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 && <EmptyRow cols={7}>{filtered ? "No expenses match these filters." : "No expenses recorded yet."}</EmptyRow>}
            {rows.map((e) => (
              <TR key={e.id}>
                <TD className="whitespace-nowrap">{formatDate(e.date)}</TD>
                <TD>
                  <Badge tone="earth">{e.category}</Badge>
                </TD>
                <TD className="max-w-xs truncate text-stone-600">{e.note ?? "-"}</TD>
                <TD className="uppercase">{e.mode}</TD>
                <TD className="text-stone-600">{e.user_name ?? "-"}</TD>
                <TD className="text-right font-medium">{formatINR(e.amount)}</TD>
                <TD className="text-right">
                  <DeleteExpenseButton id={e.id} label={`${e.category}, ${formatINR(e.amount)}`} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
