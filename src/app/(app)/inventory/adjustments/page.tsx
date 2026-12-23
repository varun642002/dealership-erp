import Link from "next/link";
import { Boxes } from "lucide-react";
import { Alert, Card, EmptyRow, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { AdjustmentForm } from "@/components/inventory/InventoryForms";
import { InventoryTabs } from "@/components/inventory/InventoryTabs";
import { requirePerm } from "@/lib/auth";
import { formatDateTime } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { getProductOptions, getRecentAdjustments } from "@/lib/inventory";

export const metadata = { title: "Stock adjustments" };

export default async function AdjustmentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePerm("stock.adjust");
  const sp = await searchParams;
  const preset = Number(Array.isArray(sp.product) ? sp.product[0] : sp.product);
  const db = getDb();
  const products = getProductOptions(db).filter((p) => !p.serialized);
  const recent = getRecentAdjustments(db);

  return (
    <>
      <PageHeader
        title="Inventory"
        icon={<Boxes />}
        description="Correct stock after a physical count, damage or loss. Every adjustment needs a reason and is audited."
        tabs={<InventoryTabs role={user.role} active="adjustments" />}
      />
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-2 lg:self-start">
          <Card title="New adjustment" description="Increase or decrease the quantity on hand.">
            <AdjustmentForm products={products} defaultProductId={products.some((p) => p.id === preset) ? preset : undefined} />
          </Card>
          <Alert tone="info">
            Serialized machines (tractors, tillers) are not adjusted here. Add the unit from the product page instead, so the chassis and engine numbers stay in sync with stock.
          </Alert>
        </div>
        <Card title="Recent adjustments" description="The last 25 manual changes." padding="none" className="lg:col-span-3">
          <Table>
            <THead>
              <tr>
                <TH>When</TH>
                <TH>Product</TH>
                <TH numeric>Change</TH>
                <TH>Reason</TH>
                <TH>By</TH>
              </tr>
            </THead>
            <TBody>
              {recent.length === 0 && (
                <EmptyRow cols={5} title="No adjustments yet">
                  Adjustments you record will be listed here with the reason and who made them.
                </EmptyRow>
              )}
              {recent.map((m) => (
                <TR key={m.id}>
                  <TD className="whitespace-nowrap text-muted">{formatDateTime(m.at)}</TD>
                  <TD>
                    <Link href={`/inventory/stock/${m.product_id}`} className="font-medium text-ink hover:text-brand-700">
                      {m.product}
                    </Link>
                    <div className="text-small text-muted">{m.sku}</div>
                  </TD>
                  <TD numeric className={`font-semibold ${m.qty_delta > 0 ? "text-success-ink" : "text-danger-ink"}`}>
                    {m.qty_delta > 0 ? `+${m.qty_delta}` : m.qty_delta}
                  </TD>
                  <TD className="text-muted">{m.reason ?? "-"}</TD>
                  <TD className="text-muted">{m.user_name ?? "System"}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      </div>
    </>
  );
}
