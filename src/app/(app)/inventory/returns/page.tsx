import { Badge, ButtonLink, Card, CardBody, CardHeader, EmptyRow, Input, PageHeader, Table, TBody, TD, TH, THead, TR, buttonClass } from "@/components/ui";
import { InventoryTabs } from "@/components/inventory/InventoryTabs";
import { ReturnLineForm } from "@/components/inventory/InventoryForms";
import { requirePerm } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { findInvoiceByNo, getRecentReturns, getReturnableLines } from "@/lib/inventory";
import { can } from "@/lib/permissions";

export const metadata = { title: "Sales returns" };

export default async function ReturnsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePerm("sales.view");
  const sp = await searchParams;
  const raw = Array.isArray(sp.invoice) ? sp.invoice[0] : sp.invoice;
  const invoiceNo = (raw ?? "").trim().slice(0, 40);
  const canEdit = can(user.role, "stock.adjust");
  const db = getDb();
  const invoice = invoiceNo ? findInvoiceByNo(db, invoiceNo) : undefined;
  const lines = invoice ? getReturnableLines(db, invoice.id) : [];
  const recent = getRecentReturns(db);

  return (
    <>
      <PageHeader title="Inventory" description="Customer returns put goods back into stock and are linked to the original invoice." />
      <InventoryTabs role={user.role} active="returns" />

      <Card className="mb-6">
        <CardHeader title="Find the invoice" />
        <CardBody>
          <form method="get" className="flex flex-wrap items-end gap-3">
            <div className="min-w-56 flex-1">
              <label htmlFor="invoice" className="mb-1 block text-xs font-medium text-stone-600">Invoice number</label>
              <Input id="invoice" name="invoice" defaultValue={invoiceNo} placeholder="e.g. INV-2026-0001" required />
            </div>
            <button type="submit" className={buttonClass("primary")}>Find</button>
            {invoiceNo && <ButtonLink href="/inventory/returns" variant="ghost">Clear</ButtonLink>}
          </form>

          {invoiceNo && !invoice && <p className="mt-4 text-sm text-red-700">No invoice found with number &quot;{invoiceNo}&quot;.</p>}

          {invoice && (
            <div className="mt-5">
              <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold text-stone-900">{invoice.no}</span>
                <span className="text-stone-500">{formatDate(invoice.date)}</span>
                <span className="text-stone-500">{invoice.customer}</span>
                <Badge tone={invoice.status === "cancelled" ? "red" : "gray"}>{invoice.status}</Badge>
              </div>
              {invoice.status === "cancelled" ? (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  This invoice is cancelled, so its stock was already restored. Returns cannot be recorded against it.
                </p>
              ) : lines.length === 0 ? (
                <p className="text-sm text-stone-500">This invoice has no stock items to return.</p>
              ) : (
                <div className="rounded-lg border border-stone-200">
                  <Table>
                    <THead>
                      <tr>
                        <TH>Item</TH>
                        <TH className="text-right">Sold</TH>
                        <TH className="text-right">Returnable</TH>
                        <TH>{canEdit ? "Return" : ""}</TH>
                      </tr>
                    </THead>
                    <TBody>
                      {lines.map((l) => (
                        <TR key={`${l.product_id}-${l.machine_unit_id ?? "x"}`}>
                          <TD>
                            <span className="font-medium text-stone-900">{l.name}</span>
                            <div className="text-xs text-stone-500">
                              {l.sku}
                              {l.chassis_no ? ` - chassis ${l.chassis_no}` : ""}
                            </div>
                          </TD>
                          <TD className="text-right tabular-nums">{l.sold}</TD>
                          <TD className="text-right tabular-nums">{l.returnable}</TD>
                          <TD>
                            {l.returnable === 0 ? (
                              <span className="text-xs text-stone-500">Already returned</span>
                            ) : canEdit ? (
                              <ReturnLineForm invoiceId={invoice.id} productId={l.product_id} machineUnitId={l.machine_unit_id} max={l.returnable} />
                            ) : (
                              <span className="text-xs text-stone-500">Ask inventory staff to process the return</span>
                            )}
                          </TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                </div>
              )}
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Recent returns" />
        <Table>
          <THead>
            <tr>
              <TH>Date</TH>
              <TH>Invoice</TH>
              <TH>Product</TH>
              <TH className="text-right">Qty</TH>
              <TH>Reason</TH>
            </tr>
          </THead>
          <TBody>
            {recent.length === 0 && <EmptyRow cols={5}>No sales returns recorded yet.</EmptyRow>}
            {recent.map((r) => (
              <TR key={r.id}>
                <TD className="whitespace-nowrap text-stone-600">{formatDate(r.date)}</TD>
                <TD className="font-medium text-stone-900">{r.invoice_no}</TD>
                <TD>
                  {r.product}
                  <div className="text-xs text-stone-500">{r.sku}</div>
                </TD>
                <TD className="text-right font-semibold tabular-nums">{r.qty}</TD>
                <TD className="text-stone-600">{r.reason ?? "-"}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
