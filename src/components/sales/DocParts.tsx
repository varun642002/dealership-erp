import { formatDate } from "@/lib/dates";
import { formatINR, formatNumber } from "@/lib/money";
import type { DealerProfile, DocItem } from "@/lib/sales/queries";

export function DealerHeader({ dealer, title, right }: { dealer: DealerProfile; title: string; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-4">
      <div>
        <p className="text-lg font-bold text-stone-900">{dealer.name || "Dealership"}</p>
        {dealer.address && <p className="mt-0.5 max-w-sm text-xs text-stone-600">{dealer.address}</p>}
        <p className="mt-0.5 text-xs text-stone-600">
          {[dealer.phone && `Ph: ${dealer.phone}`, dealer.email].filter(Boolean).join(" | ")}
        </p>
        {dealer.gstin && <p className="mt-0.5 text-xs font-medium text-stone-700">GSTIN: {dealer.gstin}</p>}
      </div>
      <div className="text-right">
        <p className="text-xl font-bold tracking-wide text-brand-700">{title}</p>
        {right}
      </div>
    </div>
  );
}

export function MetaLine({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <p className="text-xs text-stone-600">
      <span className="text-stone-500">{label}: </span>
      <span className="font-medium text-stone-900">{value}</span>
    </p>
  );
}

export function PartyBox({
  heading,
  customer,
}: {
  heading: string;
  customer: {
    customer_name: string;
    customer_phone: string;
    customer_gstin: string | null;
    customer_village: string | null;
    customer_district: string | null;
    customer_state: string | null;
  };
}) {
  const place = [customer.customer_village, customer.customer_district, customer.customer_state].filter(Boolean).join(", ");
  return (
    <div className="rounded-lg bg-stone-50 p-3 text-sm">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">{heading}</p>
      <p className="mt-1 font-semibold text-stone-900">{customer.customer_name}</p>
      {place && <p className="text-xs text-stone-600">{place}</p>}
      <p className="text-xs text-stone-600">Ph: {customer.customer_phone}</p>
      {customer.customer_gstin && <p className="text-xs text-stone-600">GSTIN: {customer.customer_gstin}</p>}
    </div>
  );
}

export function ItemsTable({ items, isIgst }: { items: DocItem[]; isIgst: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-xs">
        <thead className="border-y border-stone-300 bg-stone-50 uppercase tracking-wide text-stone-600">
          <tr>
            <th className="px-2 py-2">#</th>
            <th className="px-2 py-2">Description</th>
            <th className="px-2 py-2">HSN</th>
            <th className="px-2 py-2 text-right">Qty</th>
            <th className="px-2 py-2 text-right">Rate</th>
            <th className="px-2 py-2 text-right">Disc.</th>
            <th className="px-2 py-2 text-right">Taxable</th>
            <th className="px-2 py-2 text-right">GST</th>
            {isIgst ? (
              <th className="px-2 py-2 text-right">IGST</th>
            ) : (
              <>
                <th className="px-2 py-2 text-right">CGST</th>
                <th className="px-2 py-2 text-right">SGST</th>
              </>
            )}
            <th className="px-2 py-2 text-right">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {items.map((it, i) => {
            const discount = Math.max(0, Math.round(it.qty * it.rate) - it.taxable);
            return (
              <tr key={it.id} className="align-top">
                <td className="px-2 py-2 text-stone-500">{i + 1}</td>
                <td className="px-2 py-2">
                  <p className="font-medium text-stone-900">{it.description}</p>
                  {it.sku && <p className="text-[11px] text-stone-500">{it.sku}</p>}
                  {it.chassis_no && (
                    <p className="text-[11px] text-stone-600">
                      Chassis: {it.chassis_no}
                      {it.engine_no ? ` | Engine: ${it.engine_no}` : ""}
                      {it.serial_no ? ` | Serial: ${it.serial_no}` : ""}
                      {it.mfg_year ? ` | Mfg: ${it.mfg_year}` : ""}
                    </p>
                  )}
                  {it.warranty_end && (
                    <p className="text-[11px] text-stone-600">
                      Warranty: {formatDate(it.warranty_start)} to {formatDate(it.warranty_end)}
                    </p>
                  )}
                </td>
                <td className="px-2 py-2 text-stone-600">{it.hsn || "-"}</td>
                <td className="px-2 py-2 text-right">{formatNumber(it.qty)}</td>
                <td className="px-2 py-2 text-right">{formatINR(it.rate)}</td>
                <td className="px-2 py-2 text-right">{discount ? formatINR(discount) : "-"}</td>
                <td className="px-2 py-2 text-right">{formatINR(it.taxable)}</td>
                <td className="px-2 py-2 text-right">{it.gst_rate}%</td>
                {isIgst ? (
                  <td className="px-2 py-2 text-right">{formatINR(it.igst)}</td>
                ) : (
                  <>
                    <td className="px-2 py-2 text-right">{formatINR(it.cgst)}</td>
                    <td className="px-2 py-2 text-right">{formatINR(it.sgst)}</td>
                  </>
                )}
                <td className="px-2 py-2 text-right font-medium">{formatINR(it.total)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function TotalsBox({
  doc,
  extra,
}: {
  doc: { is_igst: number; taxable: number; cgst: number; sgst: number; igst: number; total: number };
  extra?: { label: string; value: string; strong?: boolean }[];
}) {
  const rows: { label: string; value: string; strong?: boolean }[] = [{ label: "Taxable value", value: formatINR(doc.taxable) }];
  if (doc.is_igst) rows.push({ label: "IGST", value: formatINR(doc.igst) });
  else rows.push({ label: "CGST", value: formatINR(doc.cgst) }, { label: "SGST", value: formatINR(doc.sgst) });
  rows.push({ label: "Grand total", value: formatINR(doc.total), strong: true }, ...(extra ?? []));
  return (
    <div className="ml-auto w-full max-w-xs space-y-1 text-sm">
      {rows.map((r) => (
        <div
          key={r.label}
          className={r.strong ? "flex justify-between border-t border-stone-300 pt-1 text-base font-bold text-stone-900" : "flex justify-between text-stone-600"}
        >
          <span>{r.label}</span>
          <span>{r.value}</span>
        </div>
      ))}
    </div>
  );
}
