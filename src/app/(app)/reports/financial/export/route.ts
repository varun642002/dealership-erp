import { getCashBook } from "@/lib/accounts/cashbook";
import { getPayablesSummary } from "@/lib/accounts/payables";
import { AGEING_BUCKETS, getReceivablesSummary } from "@/lib/accounts/receivables";
import { requirePerm } from "@/lib/auth";
import { parseRange } from "@/lib/dashboard/range";
import { getDb } from "@/lib/db";
import { csvResponse, rs, sectionsCsv } from "@/lib/reports/csv";
import { cashByMode, financialsForRange, profitOf, sumFinancials } from "@/lib/reports/financial";

export async function GET(req: Request) {
  await requirePerm("reports.financial");
  const url = new URL(req.url);
  const range = parseRange({ from: url.searchParams.get("from") ?? undefined, to: url.searchParams.get("to") ?? undefined });
  const db = getDb();
  const rows = financialsForRange(db, range);
  const t = sumFinancials(rows);
  const recv = getReceivablesSummary(db);
  const pay = getPayablesSummary(db);
  const book = getCashBook(db, { from: range.from, to: range.to });
  const csv = sectionsCsv(
    [
      {
        title: "Monthly profit and loss (profit = sales excl. GST - purchase cost - expenses)",
        header: ["Month", "Sales incl. GST (INR)", "Sales excl. GST (INR)", "Purchase cost (INR)", "Service revenue (INR)", "Parts revenue (INR)", "Expenses (INR)", "Profit (INR)"],
        rows: [
          ...rows.map((r) => [r.month, rs(r.sales), rs(r.salesExGst), rs(r.purchaseCost), rs(r.serviceRevenue), rs(r.partsRevenue), rs(r.expenses), rs(profitOf(r))]),
          ["Total", rs(t.sales), rs(t.salesExGst), rs(t.purchaseCost), rs(t.serviceRevenue), rs(t.partsRevenue), rs(t.expenses), rs(t.profit)],
        ],
      },
      {
        title: `Receivable ageing as of ${recv.asOf}`,
        header: ["Customer", ...AGEING_BUCKETS.map((b) => `${b} days (INR)`), "Total (INR)"],
        rows: [
          ...recv.customers.map((c) => [c.name, ...AGEING_BUCKETS.map((b) => rs(c.buckets[b])), rs(c.outstanding)]),
          ["Total", ...AGEING_BUCKETS.map((b) => rs(recv.buckets[b])), rs(recv.total)],
        ],
      },
      {
        title: `Payables as of ${pay.asOf}`,
        header: ["Supplier", ...AGEING_BUCKETS.map((b) => `${b} days (INR)`), "Total (INR)"],
        rows: [
          ...pay.suppliers.map((s) => [s.name, ...AGEING_BUCKETS.map((b) => rs(s.buckets[b])), rs(s.outstanding)]),
          ["Total", ...AGEING_BUCKETS.map((b) => rs(pay.buckets[b])), rs(pay.total)],
        ],
      },
      {
        title: "Cash book summary",
        header: ["Mode", "Received (INR)", "Paid out (INR)", "Net (INR)"],
        rows: [
          ["Opening balance", null, null, rs(book.opening)],
          ...cashByMode(book.entries).map((m) => [m.mode, rs(m.inflow), rs(m.outflow), rs(m.inflow - m.outflow)]),
          ["Closing balance", rs(book.totals.inflow), rs(book.totals.outflow), rs(book.totals.closing)],
        ],
      },
    ],
    [["Financial report"], ["From", range.from], ["To", range.to]],
  );
  return csvResponse(csv, `financial-report-${range.from}-to-${range.to}.csv`);
}
