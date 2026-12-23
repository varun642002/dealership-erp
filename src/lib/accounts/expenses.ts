import { all, get, run, type DB } from "@/lib/db";
import { UserError } from "@/lib/errors";

export const EXPENSE_CATEGORIES = [
  "Rent",
  "Salaries",
  "Electricity",
  "Transport",
  "Marketing",
  "Repairs & maintenance",
  "Office supplies",
  "Insurance",
  "Taxes & fees",
  "Miscellaneous",
] as const;

export const EXPENSE_MODES = ["cash", "upi", "bank", "cheque"] as const;
export type ExpenseMode = (typeof EXPENSE_MODES)[number];

export type ExpenseRow = {
  id: number;
  date: string;
  category: string;
  amount: number;
  mode: ExpenseMode;
  note: string | null;
  user_name: string | null;
};

export type ExpenseFilter = { month?: string; category?: string; q?: string };

function where(f: ExpenseFilter): { sql: string; params: string[] } {
  const parts: string[] = [];
  const params: string[] = [];
  if (f.month && /^\d{4}-\d{2}$/.test(f.month)) {
    parts.push("substr(e.date, 1, 7) = ?");
    params.push(f.month);
  }
  if (f.category?.trim()) {
    parts.push("e.category = ?");
    params.push(f.category.trim());
  }
  if (f.q?.trim()) {
    parts.push("(e.note LIKE ? OR e.category LIKE ?)");
    const like = `%${f.q.trim()}%`;
    params.push(like, like);
  }
  return { sql: parts.length ? "WHERE " + parts.join(" AND ") : "", params };
}

export function listExpenses(db: DB, f: ExpenseFilter = {}, limit = 500): ExpenseRow[] {
  const w = where(f);
  return all<ExpenseRow>(
    db,
    `SELECT e.id, e.date, e.category, e.amount, e.mode, e.note, u.name AS user_name
       FROM expenses e LEFT JOIN users u ON u.id = e.user_id ${w.sql}
      ORDER BY e.date DESC, e.id DESC LIMIT ${Math.min(Math.max(limit, 1), 2000)}`,
    ...w.params,
  );
}

export function expenseTotals(db: DB, f: ExpenseFilter = {}): { total: number; count: number; byCategory: { category: string; amount: number }[] } {
  const w = where(f);
  const t = get<{ total: number; n: number }>(db, `SELECT COALESCE(SUM(e.amount), 0) AS total, COUNT(*) AS n FROM expenses e ${w.sql}`, ...w.params);
  const byCategory = all<{ category: string; amount: number }>(
    db,
    `SELECT e.category, SUM(e.amount) AS amount FROM expenses e ${w.sql} GROUP BY e.category ORDER BY amount DESC`,
    ...w.params,
  );
  return { total: t?.total ?? 0, count: t?.n ?? 0, byCategory };
}

export function createExpense(
  db: DB,
  input: { date: string; category: string; amount: number; mode: ExpenseMode; note?: string | null; userId?: number | null },
): { id: number } {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new UserError("Amount must be greater than zero.", { amount: "Enter an amount" });
  if (!input.category.trim()) throw new UserError("Category is required.", { category: "Required" });
  const id = run(
    db,
    "INSERT INTO expenses(date, category, amount, mode, note, user_id) VALUES(?,?,?,?,?,?)",
    input.date,
    input.category.trim(),
    input.amount,
    input.mode,
    input.note?.trim() || null,
    input.userId ?? null,
  ).lastInsertRowid;
  return { id };
}

export function deleteExpense(db: DB, id: number): ExpenseRow {
  const row = get<ExpenseRow>(
    db,
    "SELECT e.id, e.date, e.category, e.amount, e.mode, e.note, NULL AS user_name FROM expenses e WHERE e.id = ?",
    id,
  );
  if (!row) throw new UserError("Expense not found.");
  run(db, "DELETE FROM expenses WHERE id = ?", id);
  return row;
}
