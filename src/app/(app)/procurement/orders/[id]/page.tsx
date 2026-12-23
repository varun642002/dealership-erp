import Link from "next/link";
import { AlertCircle, CalendarDays, ClipboardList, Clock, Receipt, Truck, Wallet } from "lucide-react";
import { notFound } from "next/navigation";
import { PayButton } from "@/components/procurement/PayButton";
import { InvoiceButton } from "@/components/procurement/InvoiceForm";
import { PoActions } from "@/components/procurement/PoActions";
import { PoStepper } from "@/components/procurement/PoStepper";
import { RecordHeader } from "@/components/procurement/RecordHeader";
import { ReceiveForm } from "@/components/procurement/ReceiveForm";
import { PayStatusBadge, PoStatusBadge, SourceBadge } from "@/components/procurement/shared";
import { Alert, Badge, Card, DescriptionList, EmptyRow, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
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
      <RecordHeader
        backHref="/procurement/orders"
        backLabel="Purchase orders"
        name={po.no}
        icon={<ClipboardList />}
        badges={
          <>
            <PoStatusBadge status={po.status} />
            <SourceBadge source={po.source} />
          </>
        }
        facts={[
          { icon: <Truck />, label: <Link href={`/procurement/suppliers/${po.supplier_id}`} className="font-medium text-ink hover:text-brand-700 hover:underline">{po.supplier_name}</Link> },
          { icon: <CalendarDays />, label: `Ordered ${formatDate(po.date)}` },
          ...(po.status === "ordered" && po.expected_date ? [{ icon: <Clock />, label: `Expected ${formatDate(po.expected_date)}` }] : []),
        ]}
        actions={
          <>
            {open && <InvoiceButton pos={billable} today={today} initialPoId={po.id} label="Record invoice" variant="secondary" />}
            {open && <PayButton poId={po.id} balance={balance} today={today} variant={po.status === "received" ? "primary" : "secondary"} />}
            <PoActions poId={po.id} status={po.status} paid={po.paid} />
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Order total" value={formatINR(po.total)} hint="Excluding GST" icon={<ClipboardList />} iconTone="info" />
        <StatCard label="Billed by supplier" value={formatINR(po.billed)} hint={`${invoices.length} invoice${invoices.length === 1 ? "" : "s"}`} icon={<Receipt />} iconTone="earth" />
        <StatCard label="Paid" value={formatINR(po.paid)} icon={<Wallet />} iconTone="success" />
        <StatCard
          label="Balance"
          value={<span className={balance > 0 && po.status === "received" ? "text-danger-ink" : ""}>{formatINR(balance)}</span>}
          hint={balance > 0 && po.status !== "received" ? "Falls due once goods are received" : undefined}
          icon={<AlertCircle />}
          iconTone={balance > 0 && po.status === "received" ? "danger" : "neutral"}
        />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card title="Items" description={`${items.length} line${items.length === 1 ? "" : "s"}`} padding="none">
            <Table>
              <THead>
                <TR>
                  <TH>Product</TH>
                  <TH numeric>Qty</TH>
                  <TH numeric>Unit cost</TH>
                  <TH numeric>Amount</TH>
                </TR>
              </THead>
              <TBody>
                {items.map((i) => (
                  <TR key={i.id}>
                    <TD>
                      <div className="font-medium text-ink">{i.name}</div>
                      <div className="flex items-center gap-1.5 text-small text-muted">
                        <span className="font-mono">{i.sku}</span>
                        {i.serialized ? <Badge tone="info" size="sm" dot={false}>Serialized</Badge> : null}
                      </div>
                    </TD>
                    <TD numeric>{i.qty}</TD>
                    <TD numeric>{formatINR(i.unit_cost)}</TD>
                    <TD numeric>{formatINR(i.line_total)}</TD>
                  </TR>
                ))}
                <TR>
                  <TD colSpan={3} align="right" className="font-medium text-muted">
                    Total
                  </TD>
                  <TD numeric className="text-section font-semibold">
                    {formatINR(po.total)}
                  </TD>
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
            <Alert tone="success" title="Goods received into stock">
              <Link href="/inventory/stock" className="font-medium underline underline-offset-2">
                View stock
              </Link>
            </Alert>
          )}

          <Card title="Supplier invoices" description={`${invoices.length} recorded`} padding="none">
            <Table>
              <THead>
                <TR>
                  <TH>Invoice no.</TH>
                  <TH>Date</TH>
                  <TH numeric>Amount</TH>
                  <TH>Payment</TH>
                </TR>
              </THead>
              <TBody>
                {invoices.length === 0 && (
                  <EmptyRow cols={4} icon={<Receipt />} title="No supplier invoice recorded">
                    Record the supplier bill to track what is owed against this order.
                  </EmptyRow>
                )}
                {invoices.map((v) => (
                  <TR key={v.id}>
                    <TD className="font-medium">{v.supplier_invoice_no}</TD>
                    <TD className="whitespace-nowrap">{formatDate(v.date)}</TD>
                    <TD numeric>{formatINR(v.amount)}</TD>
                    <TD>
                      <PayStatusBadge status={v.payment_status} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>

          <Card title="Payments to supplier" description={`${payments.length} payment${payments.length === 1 ? "" : "s"}`} padding="none">
            <Table>
              <THead>
                <TR>
                  <TH>Date</TH>
                  <TH>Mode</TH>
                  <TH numeric>Amount</TH>
                </TR>
              </THead>
              <TBody>
                {payments.length === 0 && (
                  <EmptyRow cols={3} icon={<Wallet />} title="No payments made yet">
                    Payments you record against this order will appear here.
                  </EmptyRow>
                )}
                {payments.map((p) => (
                  <TR key={p.id}>
                    <TD className="whitespace-nowrap">{formatDate(p.date)}</TD>
                    <TD className="uppercase">{p.mode}</TD>
                    <TD numeric>{formatINR(p.amount)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Progress">
            <PoStepper status={po.status} date={po.date} expectedDate={po.expected_date} />
          </Card>
          <Card title="Supplier">
            <DescriptionList
              columns={1}
              items={[
                { label: "Name", value: <Link href={`/procurement/suppliers/${po.supplier_id}`} className="font-medium text-brand-700 hover:underline">{po.supplier_name}</Link> },
                { label: "Phone", value: po.supplier_phone },
                { label: "GSTIN", value: po.supplier_gstin ? <span className="font-mono text-small">{po.supplier_gstin}</span> : null },
              ]}
            />
          </Card>
        </div>
      </div>
    </>
  );
}
