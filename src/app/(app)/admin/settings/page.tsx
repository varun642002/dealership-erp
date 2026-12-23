import { Settings } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { SettingsForm } from "./SettingsForm";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requirePerm("settings.edit");
  return (
    <>
      <PageHeader icon={<Settings />} title="Settings" description="Dealership details used on quotations and invoices. The state decides CGST+SGST vs IGST." />
      <SettingsForm values={getSettings(getDb())} />
    </>
  );
}
