import Link from "next/link";
import { Boxes } from "lucide-react";
import { Alert, Card, CardFooter, EmptyRow, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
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
      <PageHeader
        title="Inventory"
        icon={<Boxes />}
        description="Move stock between the warehouse, showroom and service workshop. The total on hand does not change."
        tabs={<InventoryTabs role={user.role} active="transfers" />}
      />
      <div className="grid gap-6 lg:grid-cols-5">
        {canEdit && (
          <div className="space-y-4 lg:col-span-2 lg:self-start">
            <Card title="New transfer" description="Pick a product and the two locations.">
              <TransferForm products={products} locations={[...LOCATIONS]} />
            </Card>
            <Alert tone="info">Each transfer is logged in the product ledger as an out and an in entry that net to zero.</Alert>
          </div>
        )}
        <Card title="Recent transfers" description="The last 25 movements between locations." padding="none" className={canEdit ? "lg:col-span-3" : "lg:col-span-5"}>
          <Table>
            <THead>
              <tr>
                <TH>Date</TH>
                <TH>Product</TH>
                <TH numeric>Qty</TH>
                <TH>From</TH>
                <TH>To</TH>
                <TH>By</TH>
              </tr>
            </THead>
            <TBody>
              {recent.length === 0 && (
                <EmptyRow cols={6} title="No transfers yet">
                  {canEdit ? "Record a transfer to move stock between locations." : "Transfers between locations will be listed here."}
                </EmptyRow>
              )}
              {recent.map((t) => (
                <TR key={t.id}>
                  <TD className="whitespace-nowrap text-muted">{formatDate(t.date)}</TD>
                  <TD>
                    <span className="font-medium text-ink">{t.product}</span>
                    <div className="text-small text-muted">{t.sku}</div>
                  </TD>
                  <TD numeric className="font-semibold">{t.qty}</TD>
                  <TD>{t.from_location}</TD>
                  <TD>{t.to_location}</TD>
                  <TD className="text-muted">{t.user_name ?? "System"}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
          {recent.length > 0 && (
            <CardFooter className="justify-start">
              <span>
                See a product&apos;s full movement history in its <Link href="/inventory/stock" className="text-brand-700 hover:underline">stock ledger</Link>.
              </span>
            </CardFooter>
          )}
        </Card>
      </div>
    </>
  );
}
