import { Boxes } from "lucide-react";
import { Alert, Button, ButtonLink, Card, EmptyRow, FilterBar, PageHeader, SearchInput, StatusBadge, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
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
      <PageHeader
        title="Inventory"
        icon={<Boxes />}
        description="Customer returns put goods back into stock and are linked to the original invoice."
        tabs={<InventoryTabs role={user.role} active="returns" />}
      />

      <Card title="Find the invoice" description="Enter the invoice number to see which items can still be returned." className="mb-6">
        <FilterBar>
          <SearchInput name="invoice" required defaultValue={invoiceNo} placeholder="Invoice number, e.g. INV-2026-0001" aria-label="Invoice number" className="max-w-md" />
          <Button type="submit">Find invoice</Button>
          {invoiceNo && <ButtonLink href="/inventory/returns" variant="ghost">Clear</ButtonLink>}
        </FilterBar>

        {invoiceNo && !invoice && (
          <Alert tone="danger" className="mt-4">
            No invoice found with number &quot;{invoiceNo}&quot;. Check the number and try again.
          </Alert>
        )}

        {invoice && (
          <div className="mt-5">
            <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-body">
              <span className="font-semibold text-ink">{invoice.no}</span>
              <span className="text-muted">{formatDate(invoice.date)}</span>
              <span className="text-muted">{invoice.customer}</span>
              <StatusBadge status={invoice.status} />
            </div>
            {invoice.status === "cancelled" ? (
              <Alert tone="warning">This invoice is cancelled, so its stock was already restored. Returns cannot be recorded against it.</Alert>
            ) : lines.length === 0 ? (
              <Alert tone="info">This invoice has no stock items to return.</Alert>
            ) : (
              <div className="rounded-xl border border-line">
                <Table>
                  <THead>
                    <tr>
                      <TH>Item</TH>
                      <TH numeric>Sold</TH>
                      <TH numeric>Returnable</TH>
                      <TH>{canEdit ? "Return" : ""}</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {lines.map((l) => (
                      <TR key={`${l.product_id}-${l.machine_unit_id ?? "x"}`}>
                        <TD>
                          <span className="font-medium text-ink">{l.name}</span>
                          <div className="text-small text-muted">
                            {l.sku}
                            {l.chassis_no ? ` - chassis ${l.chassis_no}` : ""}
                          </div>
                        </TD>
                        <TD numeric>{l.sold}</TD>
                        <TD numeric>{l.returnable}</TD>
                        <TD>
                          {l.returnable === 0 ? (
                            <span className="text-small text-muted">Already returned</span>
                          ) : canEdit ? (
                            <ReturnLineForm invoiceId={invoice.id} productId={l.product_id} machineUnitId={l.machine_unit_id} max={l.returnable} />
                          ) : (
                            <span className="text-small text-muted">Ask inventory staff to process the return</span>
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
      </Card>

      <Card title="Recent returns" description="The last 25 customer returns." padding="none">
        <Table>
          <THead>
            <tr>
              <TH>Date</TH>
              <TH>Invoice</TH>
              <TH>Product</TH>
              <TH numeric>Qty</TH>
              <TH>Reason</TH>
            </tr>
          </THead>
          <TBody>
            {recent.length === 0 && (
              <EmptyRow cols={5} title="No sales returns yet">
                Search for an invoice above to return goods to stock.
              </EmptyRow>
            )}
            {recent.map((r) => (
              <TR key={r.id}>
                <TD className="whitespace-nowrap text-muted">{formatDate(r.date)}</TD>
                <TD className="font-medium text-ink">{r.invoice_no}</TD>
                <TD>
                  {r.product}
                  <div className="text-small text-muted">{r.sku}</div>
                </TD>
                <TD numeric className="font-semibold">{r.qty}</TD>
                <TD className="text-muted">{r.reason ?? "-"}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
