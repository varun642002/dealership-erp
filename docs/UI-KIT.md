# UI kit

Design direction: warm-neutral light theme, one emerald accent, hairline borders, soft green-tinted shadows, Geist Sans/Mono.
Everything is exported from `@/components/ui`. Tokens live in `src/app/globals.css` (`@theme`).

## Tokens

Use semantic utilities; avoid raw hex.

| Purpose | Utilities |
|---|---|
| Page / card / subtle surface | `bg-canvas`, `bg-surface`, `bg-surface-2`, `hover:bg-surface-hover` |
| Borders | `border-line` (default), `border-line-soft` (inside cards), `border-line-strong` (inputs) |
| Text | `text-ink`, `text-muted` (secondary, AA), `text-faint` (placeholders/hints only) |
| Accent | `bg-accent`, `text-accent`, `bg-accent-soft`, `text-accent-ink`, scale `brand-50..950` |
| Dark rail | `bg-ink-800` (sidebar), `ink-500..950` |
| Tones | `bg-{success,warning,danger,info,neutral,earth}-soft` + `text-{...}-ink`, dot `bg-{...}` |
| Radii | `rounded-lg` 10px (controls), `rounded-xl` 14px (cards), `rounded-2xl` 18px (modals) |
| Shadows | `shadow-xs/sm/md/lg/xl` (tinted green) |
| Type | `text-title` 24/600, `text-section` 15/600, `text-body` 14, `text-small` 12.5, `text-label` 12/500, `text-kpi` 26/600 |
| Motion | `animate-fade-up`, `animate-fade-in`, `animate-pop-in`, `animate-slide-in-right`; `.page-enter` staggers children (already on `<main>`) |

Legacy `brand-*`, `stone-*`, `earth-*` still work and now map to the new palette. Numbers: use `tnum` or `tabular-nums`; any `td.text-right` is tabular automatically.
Headings are sentence case, weights 400/500/600 only.

## Components

- `Button` variant `primary|secondary|ghost|danger|soft`, size `sm|md|lg`, `loading`, `iconOnly` (add `aria-label`). `ButtonLink` same props + `href`. `buttonClass(variant,size,className,iconOnly)` for custom elements. `SubmitButton` (inside forms, shows spinner while pending).
- `Input` (38px) optional `leadingIcon`, `prefix` ("₹"), `suffix`, `invalid`. With an adornment, `className` styles the wrapper and `inputClassName` the input. `Select`, `Textarea` take `invalid`. `FormField label htmlFor error hint required optional`.
- `Card` (`title`, `description`, `actions`, `padding="none|sm|md|lg"`, `tone`, `hover`), `CardHeader`, `CardBody`, `CardFooter`. A `Card` without `title` adds no padding (put `CardBody`/`Table` inside, as before).
- `Badge tone dot size` (tones: legacy gray/green/red/amber/blue/earth or neutral/success/danger/warning/info/earth). `StatusBadge status [scope="job"]`, `statusTone(status, scope?)`, `statusLabel(status)`: one map for invoice, quotation, order, delivery, enquiry, job, PO, stock and reorder statuses.
- `Table` (`dense`, `framed`, `stickyHeader`, `maxHeight`), `THead TBody TR`, `TH/TD` (`numeric` or `align="right|center"`), `EmptyRow cols title icon action`, `TableCard toolbar footer` (card wrapper with toolbar row and pagination footer).
- `PageHeader title description actions backHref backLabel badges icon breadcrumbs tabs`.
- `StatCard label value hint icon iconTone delta deltaInverse sparkline href`, `DeltaChip pct`, `Sparkline values`.
- `Modal open onClose title description size footer`, `SlideOver` (same props, right drawer). Both trap focus, close on Esc, lock scroll.
- `Tabs items active variant` (link based, server safe), `TabButtons items value onChange` (client).
- `EmptyState icon title description action compact`, `Skeleton`, `TableSkeleton`, `CardSkeleton`, `StatCardSkeleton`.
- `Toolbar`, `FilterBar` (GET form), `SearchInput`, `FilterSelect`, `FilterChip`, `ResultCount`.
- `Avatar name size`, `DescriptionList items columns` / `KeyValue`, `Alert tone title` (alias `Callout`), `Tooltip content`, `Kbd`, `ProgressBar value max tone`, `Pagination basePath params page pageSize total noun`, `Spinner`.
- Charts (server SVG): `forecasting/LineChart`, `forecasting/BarChart` (props unchanged). `dashboard/AreaChart` (client, hover readout), `dashboard/HBarList`.

## Page patterns

List page:

```tsx
<PageHeader title="Products" description="..." actions={<ButtonLink href="/products/new"><Plus size={16}/> New product</ButtonLink>}
  tabs={<Tabs active={kind ?? "all"} items={[{ label: "All", value: "all", href: "/products" }, ...]} />} />
<TableCard
  toolbar={<FilterBar><SearchInput name="q" defaultValue={q} /><FilterSelect name="category" aria-label="Category">...</FilterSelect><Button type="submit" variant="secondary">Filter</Button><ResultCount>{total} products</ResultCount></FilterBar>}
  footer={<Pagination basePath="/products" params={{ q }} page={page} pageSize={20} total={total} noun="products" />}>
  <Table stickyHeader>
    <THead><tr><TH>Name</TH><TH numeric>Price</TH><TH>Status</TH></tr></THead>
    <TBody>
      {rows.length === 0 && <EmptyRow cols={3} title="No products" action={<ButtonLink href="/products/new" size="sm">Add one</ButtonLink>}>Try clearing the filters.</EmptyRow>}
      {rows.map(r => <TR key={r.id}><TD>{r.name}</TD><TD numeric>{formatINR(r.price)}</TD><TD><StatusBadge status={r.status} /></TD></TR>)}
    </TBody>
  </Table>
</TableCard>
```

Detail page: `PageHeader backHref title badges={<StatusBadge/>} actions`, then a two column grid: left `Card title="Overview"` with `DescriptionList columns={2}`, related tables in `TableCard`; right a narrow column of `Card`s (summary, timeline). Show errors/notices with `Alert`.

Form page: `max-w-3xl`, one `Card title` per section containing `grid gap-4 sm:grid-cols-2` of `FormField`s; actions row at the bottom (`Button` primary + `ButtonLink variant="ghost"` cancel); server errors via `<Alert tone="danger">`; field errors via `FormField error`. Money: `<Input prefix="₹" inputMode="decimal" />`.

Print pages: the shell (`aside`, `header`, `nav`, `[data-shell-chrome]`) is hidden by a global `@media print` rule; keep your own `print-doc` rules for documents.

## Shell

`components/layout`: `AppShell` (sidebar 248px, collapsible to 72px, state in the `erp-sidebar` cookie so there is no flash; mobile drawer), `Topbar` (breadcrumbs from the path and `NAV`, Ctrl/Cmd+K `CommandPalette`, `QuickCreate` filtered by `can()`, `UserMenu`), `StatusPage` (404/403). `src/app/(app)/loading.tsx` is the route skeleton.
