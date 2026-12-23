import Link from "next/link";
import { Badge, Button, Card, EmptyRow, Input, Select, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { PageHeader } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { all, get, getDb, type SqlValue } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";

export const metadata = { title: "Audit log" };

const PAGE_SIZE = 50;

type Row = {
  id: number;
  user_id: number | null;
  user_name: string | null;
  action: string;
  entity: string | null;
  entity_id: string | null;
  detail: string | null;
  at: string;
};

type SP = { user?: string; entity?: string; action?: string; from?: string; to?: string; page?: string };

export default async function AuditPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePerm("audit.view");
  const sp = await searchParams;
  const db = getDb();

  const where: string[] = [];
  const params: SqlValue[] = [];
  if (sp.user && /^\d+$/.test(sp.user)) {
    where.push("user_id = ?");
    params.push(Number(sp.user));
  }
  if (sp.entity?.trim()) {
    where.push("entity = ?");
    params.push(sp.entity.trim());
  }
  if (sp.action?.trim()) {
    where.push("action LIKE ?");
    params.push(`%${sp.action.trim()}%`);
  }
  if (sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)) {
    where.push("date(at, 'localtime') >= ?");
    params.push(sp.from);
  }
  if (sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) {
    where.push("date(at, 'localtime') <= ?");
    params.push(sp.to);
  }
  const clause = where.length ? "WHERE " + where.join(" AND ") : "";
  const total = get<{ n: number }>(db, `SELECT COUNT(*) AS n FROM audit_log ${clause}`, ...params)?.n ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(sp.page) || 1), pages);
  const rows = all<Row>(db, `SELECT * FROM audit_log ${clause} ORDER BY id DESC LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const users = all<{ id: number; name: string }>(db, "SELECT id, name FROM users ORDER BY name");
  const entities = all<{ entity: string }>(db, "SELECT DISTINCT entity FROM audit_log WHERE entity IS NOT NULL ORDER BY entity");

  const qs = (p: number) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, page: String(p) })) if (v) u.set(k, v);
    return `/admin/audit?${u.toString()}`;
  };

  return (
    <>
      <PageHeader title="Audit log" description={`${total} entries. Append-only record of who did what.`} />
      <Card className="mb-4 p-4">
        <form method="get" className="grid grid-cols-2 gap-3 md:grid-cols-6">
          <Select name="user" defaultValue={sp.user ?? ""} aria-label="User">
            <option value="">All users</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </Select>
          <Select name="entity" defaultValue={sp.entity ?? ""} aria-label="Entity">
            <option value="">All entities</option>
            {entities.map((e) => (
              <option key={e.entity} value={e.entity}>{e.entity}</option>
            ))}
          </Select>
          <Input name="action" placeholder="Action contains" defaultValue={sp.action ?? ""} aria-label="Action" />
          <Input name="from" type="date" defaultValue={sp.from ?? ""} aria-label="From date" />
          <Input name="to" type="date" defaultValue={sp.to ?? ""} aria-label="To date" />
          <div className="flex gap-2">
            <Button type="submit">Filter</Button>
            <Link href="/admin/audit" className="inline-flex items-center px-2 text-sm text-stone-500 hover:text-stone-800">Reset</Link>
          </div>
        </form>
      </Card>
      <Card>
        <Table>
          <THead>
            <TR>
              <TH>When</TH>
              <TH>User</TH>
              <TH>Action</TH>
              <TH>Entity</TH>
              <TH>Detail</TH>
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 && <EmptyRow cols={5}>No audit entries match.</EmptyRow>}
            {rows.map((r) => (
              <TR key={r.id}>
                <TD className="whitespace-nowrap text-stone-500">{formatDateTime(r.at)}</TD>
                <TD>{r.user_name ?? <span className="text-stone-400">system</span>}</TD>
                <TD><Badge tone={r.action.includes("failed") ? "red" : "blue"}>{r.action}</Badge></TD>
                <TD className="whitespace-nowrap">{r.entity ? `${r.entity}${r.entity_id ? " #" + r.entity_id : ""}` : ""}</TD>
                <TD className="max-w-md truncate font-mono text-xs text-stone-500" title={r.detail ?? ""}>{r.detail}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
        <div className="flex items-center justify-between border-t border-stone-100 px-4 py-3 text-sm text-stone-600">
          <span>Page {page} of {pages}</span>
          <div className="flex gap-2">
            {page > 1 && <Link className="rounded-lg border border-stone-300 px-3 py-1 hover:bg-stone-50" href={qs(page - 1)}>Previous</Link>}
            {page < pages && <Link className="rounded-lg border border-stone-300 px-3 py-1 hover:bg-stone-50" href={qs(page + 1)}>Next</Link>}
          </div>
        </div>
      </Card>
    </>
  );
}
