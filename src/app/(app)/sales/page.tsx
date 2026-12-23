import { redirect } from "next/navigation";
import { requirePerm } from "@/lib/auth";

export default async function SalesIndex() {
  await requirePerm("sales.view");
  redirect("/sales/invoices");
}
