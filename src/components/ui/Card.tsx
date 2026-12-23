import { cn } from "@/lib/cn";

type Pad = "none" | "sm" | "md" | "lg";
const pads: Record<Pad, string> = { none: "", sm: "p-4", md: "p-5", lg: "p-6" };

export function Card({
  className,
  children,
  title,
  description,
  actions,
  padding,
  tone = "default",
  hover = false,
}: {
  className?: string;
  children?: React.ReactNode;
  /** optional built-in header; when set, children get `padding` (default "md") */
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** body padding. Without `title` the default is "none" so existing CardBody/Table children keep working */
  padding?: Pad;
  tone?: "default" | "muted" | "accent";
  /** lifts the shadow on hover (use for clickable cards) */
  hover?: boolean;
}) {
  const hasHeader = title !== undefined || actions !== undefined;
  const pad = pads[padding ?? (hasHeader ? "md" : "none")];
  return (
    <div
      className={cn(
        "rounded-xl border bg-surface shadow-sm",
        tone === "default" && "border-line",
        tone === "muted" && "border-line bg-surface-2",
        tone === "accent" && "border-brand-200 bg-brand-50/60",
        hover && "transition-[box-shadow,transform,border-color] duration-200 hover:-translate-y-px hover:border-line-strong hover:shadow-md",
        className,
      )}
    >
      {hasHeader && <CardHeader title={title} description={description} actions={actions} />}
      {pad ? <div className={pad}>{children}</div> : children}
    </div>
  );
}

export function CardHeader({
  title,
  description,
  actions,
  icon,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3 border-b border-line-soft px-5 py-3.5", className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        {icon && <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 [&_svg]:size-4">{icon}</span>}
        <div className="min-w-0">
          <h2 className="truncate text-section text-ink">{title}</h2>
          {description && <p className="mt-0.5 text-small text-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardBody({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("p-5", className)}>{children}</div>;
}

export function CardFooter({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("flex flex-wrap items-center justify-between gap-2 border-t border-line-soft bg-surface-2 px-5 py-3 text-small text-muted", className)}>{children}</div>;
}
