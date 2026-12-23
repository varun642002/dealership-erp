import { redirect } from "next/navigation";
import { requirePerm } from "@/lib/auth";

export default async function InventoryIndex() {
  await requirePerm("catalog.view");
  redirect("/inventory/stock");
}
