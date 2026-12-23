import { redirect } from "next/navigation";
import { requirePerm } from "@/lib/auth";

export default async function ServiceIndexPage() {
  await requirePerm("service.view");
  redirect("/service/jobs");
}
