import { Fragment } from "react";
import { ScrollText } from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  ButtonLink,
  EmptyRow,
  FilterBar,
  FilterChip,
  FilterSelect,
  Input,
  PageHeader,
  Pagination,
  ResultCount,
  SearchInput,
  Table,
  TableCard,
  TBody,
  TD,
  TH,
  THead,
  TR,
  type Tone,
} from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { all, get, getDb, type SqlValue } from "@/lib/db";
import { formatDate, localDateOf } from "@/lib/dates";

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

  const chipHref = (patch: Partial<SP>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, page: undefined, ...patch })) if (v) u.set(k, v);
    const q = u.toString();
    return q ? `/admin/audit?${q}` : "/admin/audit";
  };
  const filtered = Boolean(sp.user || sp.entity || sp.action || sp.from || sp.to);

  return (
    <>
      <PageHeader title="Audit log" description="Append-only record of who did what, newest first." icon={<ScrollText />} />
      <TableCard
        toolbar={
          <div className="space-y-3">
            <FilterBar>
              {sp.entity && <input type="hidden" name="entity" value={sp.entity} />}
              <FilterSelect name="user" defaultValue={sp.user ?? ""} aria-label="User">
                <option value="">All users</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </FilterSelect>
              <SearchInput name="action" placeholder="Action contains" defaultValue={sp.action ?? ""} aria-label="Action" className="min-w-44 max-w-56" />
              <Input name="from" type="date" defaultValue={sp.from ?? ""} aria-label="From date" className="w-40" />
              <Input name="to" type="date" defaultValue={sp.to ?? ""} aria-label="To date" className="w-40" />
              <Button type="submit" variant="secondary">
                Filter
              </Button>
              {filtered && (
                <ButtonLink href="/admin/audit" variant="ghost">
                  Reset
                </ButtonLink>
              )}
              <ResultCount>
                {total} entr{total === 1 ? "y" : "ies"}
              </ResultCount>
            </FilterBar>
            {entities.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-0.5" role="group" aria-label="Filter by entity">
                <FilterChip href={chipHref({ entity: undefined })} active={!sp.entity}>
                  All entities
                </FilterChip>
                {entities.map((e) => (
                  <FilterChip key={e.entity} href={chipHref({ entity: e.entity })} active={sp.entity === e.entity}>
                    {e.entity}
                  </FilterChip>
                ))}
              </div>
            )}
          </div>
        }
        footer={<Pagination basePath="/admin/audit" params={{ user: sp.user, entity: sp.entity, action: sp.action, from: sp.from, to: sp.to }} page={page} pageSize={PAGE_SIZE} total={total} noun="entries" />}
      >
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
            {rows.length === 0 && (
              <EmptyRow
                cols={5}
                icon={<ScrollText />}
                title="No audit entries match"
                action={
                  filtered ? (
                    <ButtonLink href="/admin/audit" variant="secondary" size="sm">
                      Reset filters
                    </ButtonLink>
                  ) : undefined
                }
              >
                {filtered ? "Try a wider date range or remove a filter." : "Activity will be recorded here as people use the system."}
              </EmptyRow>
            )}
            {rows.map((r, i) => {
              const day = localDateOf(r.at);
              const newDay = i === 0 || localDateOf(rows[i - 1].at) !== day;
              return (
                <Fragment key={r.id}>
                  {newDay && (
                    <TR>
                      <TD colSpan={5} className="!bg-surface-2 !py-1.5 text-label font-medium uppercase tracking-wide text-muted">
                        {formatDate(day)}
                      </TD>
                    </TR>
                  )}
                  <TR>
                    <TD className="whitespace-nowrap">
                      <span className="flex items-center gap-2.5 text-muted tnum">
                        <span aria-hidden className={`size-2 shrink-0 rounded-full ${r.action.includes("failed") ? "bg-danger" : "bg-brand-500"}`} />
                        {timeOf(r.at)}
                      </span>
                    </TD>
                    <TD>
                      {r.user_name ? (
                        <span className="flex items-center gap-2">
                          <Avatar name={r.user_name} size="xs" />
                          <span className="whitespace-nowrap">{r.user_name}</span>
                        </span>
                      ) : (
                        <span className="text-faint">System</span>
                      )}
                    </TD>
                    <TD>
                      <Badge tone={actionTone(r.action)} dot={false}>
                        {r.action}
                      </Badge>
                    </TD>
                    <TD className="whitespace-nowrap">
                      {r.entity ? (
                        <span className="flex items-center gap-1.5">
                          <span className="rounded-md bg-stone-100 px-1.5 py-0.5 text-label font-medium text-stone-700">{r.entity}</span>
                          {r.entity_id && <span className="text-small text-muted tnum">#{r.entity_id}</span>}
                        </span>
                      ) : (
                        ""
                      )}
                    </TD>
                    <TD className="max-w-md truncate font-mono text-small text-muted" title={r.detail ?? ""}>
                      {r.detail}
                    </TD>
                  </TR>
                </Fragment>
              );
            })}
          </TBody>
        </Table>
      </TableCard>
    </>
  );
}

function actionTone(action: string): Tone {
  const a = action.toLowerCase();
  if (a.includes("failed") || a.includes("denied") || a.includes("locked")) return "danger";
  if (a.includes("delete") || a.includes("remove") || a.includes("cancel") || a.includes("deactivate")) return "warning";
  if (a.includes("create") || a.includes("add") || a.includes("login")) return "success";
  return "info";
}

/** Time of day of a stored UTC timestamp, in local time. */
function timeOf(ts: string): string {
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}
