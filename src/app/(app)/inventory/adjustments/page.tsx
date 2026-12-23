import Link from "next/link";
import { Card, CardBody, CardHeader, EmptyRow, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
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
      <PageHeader title="Inventory" description="Correct stock after a physical count, damage or loss. Every adjustment needs a reason and is audited." />
      <InventoryTabs role={user.role} active="adjustments" />
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2 lg:self-start">
          <CardHeader title="New adjustment" />
          <CardBody>
            <AdjustmentForm products={products} defaultProductId={products.some((p) => p.id === preset) ? preset : undefined} />
            <p className="mt-4 text-xs text-stone-500">
              Serialized machines (tractors, tillers) are not adjusted here. Add the unit from the product page instead, so the chassis and engine numbers stay in sync with stock.
            </p>
          </CardBody>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader title="Recent adjustments" />
          <Table>
            <THead>
              <tr>
                <TH>When</TH>
                <TH>Product</TH>
                <TH className="text-right">Change</TH>
                <TH>Reason</TH>
                <TH>By</TH>
              </tr>
            </THead>
            <TBody>
              {recent.length === 0 && <EmptyRow cols={5}>No manual adjustments yet.</EmptyRow>}
              {recent.map((m) => (
                <TR key={m.id}>
                  <TD className="whitespace-nowrap text-stone-600">{formatDateTime(m.at)}</TD>
                  <TD>
                    <Link href={`/inventory/stock/${m.product_id}`} className="font-medium text-stone-900 hover:text-brand-700">
                      {m.product}
                    </Link>
                    <div className="text-xs text-stone-500">{m.sku}</div>
                  </TD>
                  <TD className={`text-right font-semibold tabular-nums ${m.qty_delta > 0 ? "text-green-700" : "text-red-700"}`}>
                    {m.qty_delta > 0 ? `+${m.qty_delta}` : m.qty_delta}
                  </TD>
                  <TD className="text-stone-600">{m.reason ?? "-"}</TD>
                  <TD className="text-stone-600">{m.user_name ?? "System"}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      </div>
    </>
  );
}
