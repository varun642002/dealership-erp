"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defineAction } from "@/lib/action";
import { EXPENSE_MODES, createExpense, deleteExpense } from "@/lib/accounts";
import { zDate, zId, zOptText, zReqText, zRupees } from "@/lib/validation";

function refresh() {
  for (const p of ["/accounts", "/dashboard", "/reports"]) revalidatePath(p, "layout");
}

const expenseSchema = z.object({
  date: zDate,
  category: zReqText(60),
  amount: zRupees.refine((v) => v > 0, "Enter an amount"),
  mode: z.enum(EXPENSE_MODES),
  note: zOptText(300),
});

export const addExpense = defineAction("expenses.manage", expenseSchema, ({ db, user, input, audit }) => {
  const { id } = createExpense(db, { ...input, userId: user.id });
  audit({ action: "expense.create", entity: "expense", entityId: id, detail: input });
  refresh();
  return { id };
});

export const removeExpense = defineAction("expenses.manage", z.object({ id: zId }), ({ db, input, audit }) => {
  const row = deleteExpense(db, input.id);
  audit({ action: "expense.delete", entity: "expense", entityId: input.id, detail: row });
  refresh();
});
