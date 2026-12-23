import Link from "next/link";
import { Card, CardBody, CardHeader, EmptyRow, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { TransferForm } from "@/components/inventory/InventoryForms";
import { InventoryTabs } from "@/components/inventory/InventoryTabs";
import { requirePerm } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { getProductOptions, getRecentTransfers, LOCATIONS } from "@/lib/inventory";
import { can } from "@/lib/permissions";

export const metadata = { title: "Stock transfers" };

export default async function TransfersPage() {
  const user = await requirePerm("catalog.view");
  const db = getDb();
  const canEdit = can(user.role, "stock.adjust");
  const products = canEdit ? getProductOptions(db).filter((p) => p.stock_qty > 0) : [];
  const recent = getRecentTransfers(db);

  return (
    <>
      <PageHeader title="Inventory" description="Move stock between the warehouse, showroom and service workshop. The total on hand does not change." />
      <InventoryTabs role={user.role} active="transfers" />
      <div className="grid gap-6 lg:grid-cols-5">
        {canEdit && (
          <Card className="lg:col-span-2 lg:self-start">
            <CardHeader title="New transfer" />
            <CardBody>
              <TransferForm products={products} locations={[...LOCATIONS]} />
              <p className="mt-4 text-xs text-stone-500">
                Each transfer is logged in the product ledger as an out and an in entry that net to zero.
              </p>
            </CardBody>
          </Card>
        )}
        <Card className={canEdit ? "lg:col-span-3" : "lg:col-span-5"}>
          <CardHeader title="Recent transfers" />
          <Table>
            <THead>
              <tr>
                <TH>Date</TH>
                <TH>Product</TH>
                <TH className="text-right">Qty</TH>
                <TH>From</TH>
                <TH>To</TH>
                <TH>By</TH>
              </tr>
            </THead>
            <TBody>
              {recent.length === 0 && <EmptyRow cols={6}>No transfers recorded yet.</EmptyRow>}
              {recent.map((t) => (
                <TR key={t.id}>
                  <TD className="whitespace-nowrap text-stone-600">{formatDate(t.date)}</TD>
                  <TD>
                    <span className="font-medium text-stone-900">{t.product}</span>
                    <div className="text-xs text-stone-500">{t.sku}</div>
                  </TD>
                  <TD className="text-right font-semibold tabular-nums">{t.qty}</TD>
                  <TD>{t.from_location}</TD>
                  <TD>{t.to_location}</TD>
                  <TD className="text-stone-600">{t.user_name ?? "System"}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
          {recent.length > 0 && (
            <p className="border-t border-stone-100 px-4 py-3 text-xs text-stone-500">
              See a product&apos;s full movement history in its <Link href="/inventory/stock" className="text-brand-700 hover:underline">stock ledger</Link>.
            </p>
          )}
        </Card>
      </div>
    </>
  );
}
