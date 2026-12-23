import Link from "next/link";
import { notFound } from "next/navigation";
import { PayButton } from "@/components/procurement/PayButton";
import { InvoiceButton } from "@/components/procurement/InvoiceForm";
import { PoActions } from "@/components/procurement/PoActions";
import { ReceiveForm } from "@/components/procurement/ReceiveForm";
import { PayStatusBadge, PoStatusBadge, SourceBadge } from "@/components/procurement/shared";
import { ButtonLink, Card, CardBody, CardHeader, EmptyRow, PageHeader, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { getPurchaseOrder } from "@/lib/procurement";

export const metadata = { title: "Purchase order" };

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePerm("purchases.manage");
  const { id } = await params;
  const detail = /^\d+$/.test(id) ? getPurchaseOrder(getDb(), Number(id)) : null;
  if (!detail) notFound();
  const { po, items, invoices, payments, balance } = detail;
  const today = todayISO();
  const open = po.status === "ordered" || po.status === "received";
  const billable = [{ id: po.id, no: po.no, supplier_name: po.supplier_name, total: po.total, billed: po.billed, paid: po.paid, status: po.status }];

  return (
    <>
      <PageHeader
        title={po.no}
        description={`${po.supplier_name} | ${formatDate(po.date)}`}
        actions={
          <>
            <ButtonLink href="/procurement/orders" variant="secondary">
              All orders
            </ButtonLink>
            {open && <InvoiceButton pos={billable} today={today} initialPoId={po.id} label="Record invoice" variant="secondary" />}
            {open && <PayButton poId={po.id} balance={balance} today={today} />}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Status"
          value={
            <span className="flex flex-wrap items-center gap-2 text-base">
              <PoStatusBadge status={po.status} />
              <SourceBadge source={po.source} />
            </span>
          }
          hint={po.status === "ordered" && po.expected_date ? `Expected ${formatDate(po.expected_date)}` : undefined}
        />
        <StatCard label="Order total" value={formatINR(po.total)} hint="Excluding GST" />
        <StatCard label="Paid" value={formatINR(po.paid)} />
        <StatCard label="Balance" value={<span className={balance > 0 && po.status === "received" ? "text-red-700" : ""}>{formatINR(balance)}</span>} hint={po.billed > po.total ? `Billed ${formatINR(po.billed)}` : undefined} />
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader title="Items" actions={<PoActions poId={po.id} status={po.status} paid={po.paid} />} />
          <Table>
            <THead>
              <TR>
                <TH>Product</TH>
                <TH className="text-right">Qty</TH>
                <TH className="text-right">Unit cost</TH>
                <TH className="text-right">Amount</TH>
              </TR>
            </THead>
            <TBody>
              {items.map((i) => (
                <TR key={i.id}>
                  <TD>
                    <div className="font-medium text-stone-900">{i.name}</div>
                    <div className="text-xs text-stone-500">
                      {i.sku}
                      {i.serialized ? " | serialized" : ""}
                    </div>
                  </TD>
                  <TD className="text-right">{i.qty}</TD>
                  <TD className="text-right">{formatINR(i.unit_cost)}</TD>
                  <TD className="text-right">{formatINR(i.line_total)}</TD>
                </TR>
              ))}
              <TR>
                <TD colSpan={3} className="text-right font-medium">
                  Total
                </TD>
                <TD className="text-right font-semibold">{formatINR(po.total)}</TD>
              </TR>
            </TBody>
          </Table>
        </Card>

        {po.status === "ordered" && (
          <ReceiveForm
            poId={po.id}
            year={new Date().getFullYear()}
            items={items.map((i) => ({ id: i.id, sku: i.sku, name: i.name, qty: i.qty, serialized: i.serialized === 1 }))}
          />
        )}
        {po.status === "received" && (
          <Card>
            <CardBody className="text-sm text-stone-600">
              Goods received into stock.{" "}
              <Link href="/inventory/stock" className="font-medium text-brand-700 hover:underline">
                View stock
              </Link>
            </CardBody>
          </Card>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Supplier invoices" />
            <Table>
              <THead>
                <TR>
                  <TH>Invoice no.</TH>
                  <TH>Date</TH>
                  <TH className="text-right">Amount</TH>
                  <TH>Payment</TH>
                </TR>
              </THead>
              <TBody>
                {invoices.length === 0 && <EmptyRow cols={4}>No supplier invoice recorded.</EmptyRow>}
                {invoices.map((v) => (
                  <TR key={v.id}>
                    <TD className="font-medium">{v.supplier_invoice_no}</TD>
                    <TD>{formatDate(v.date)}</TD>
                    <TD className="text-right">{formatINR(v.amount)}</TD>
                    <TD>
                      <PayStatusBadge status={v.payment_status} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>
          <Card>
            <CardHeader title="Payments to supplier" />
            <Table>
              <THead>
                <TR>
                  <TH>Date</TH>
                  <TH>Mode</TH>
                  <TH className="text-right">Amount</TH>
                </TR>
              </THead>
              <TBody>
                {payments.length === 0 && <EmptyRow cols={3}>No payments made yet.</EmptyRow>}
                {payments.map((p) => (
                  <TR key={p.id}>
                    <TD>{formatDate(p.date)}</TD>
                    <TD className="uppercase">{p.mode}</TD>
                    <TD className="text-right">{formatINR(p.amount)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>
        </div>
      </div>
    </>
  );
}
