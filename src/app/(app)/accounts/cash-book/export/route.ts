import { getCashBook, rupeesPlain, toCsv } from "@/lib/accounts";
import { requirePerm } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { getDb } from "@/lib/db";

export async function GET(request: Request) {
  const user = await requirePerm("expenses.manage");
  const url = new URL(request.url);
  const db = getDb();
  const book = getCashBook(db, {
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
    mode: url.searchParams.get("mode"),
  });
  const rows: (string | number | null)[][] = [
    ["Cash book", `${book.from} to ${book.to}`, book.mode ? `Mode: ${book.mode}` : "All modes"],
    [],
    ["Date", "Type", "Reference", "Particulars", "Description", "Mode", "In (INR)", "Out (INR)", "Balance (INR)"],
    [book.from, "Opening balance", "", "", "", "", "", "", rupeesPlain(book.opening)],
  ];
  for (const e of book.entries) {
    rows.push([
      e.date,
      e.kind === "receipt" ? "Receipt" : e.kind === "expense" ? "Expense" : "Supplier payment",
      e.ref,
      e.party,
      e.description,
      e.mode,
      e.inflow ? rupeesPlain(e.inflow) : "",
      e.outflow ? rupeesPlain(e.outflow) : "",
      rupeesPlain(e.balance),
    ]);
  }
  rows.push([book.to, "Closing balance", "", "", "", "", rupeesPlain(book.totals.inflow), rupeesPlain(book.totals.outflow), rupeesPlain(book.totals.closing)]);
  audit(db, { userId: user.id, userName: user.name, action: "cashbook.export", entity: "cash_book", detail: { from: book.from, to: book.to, mode: book.mode } });
  return new Response("\uFEFF" + toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="cash-book-${book.from}-to-${book.to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
