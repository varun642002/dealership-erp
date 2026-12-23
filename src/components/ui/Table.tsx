import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { EmptyState } from "./EmptyState";

/**
 * Table styling lives in globals.css (.tbl). Default is unframed so it sits inside a Card / TableCard;
 * pass `framed` for a standalone rounded, bordered table.
 */
export function Table({
  className,
  children,
  dense = false,
  framed = false,
  stickyHeader = false,
  maxHeight,
  containerClassName,
}: {
  className?: string;
  children: React.ReactNode;
  /** tighter rows (about 34px) */
  dense?: boolean;
  /** rounded bordered container with its own surface */
  framed?: boolean;
  /** header stays visible while the body scrolls (needs maxHeight, default 70vh) */
  stickyHeader?: boolean;
  /** CSS max-height of the scroll container, e.g. "480px" */
  maxHeight?: string;
  containerClassName?: string;
}) {
  return (
    <div
      className={cn("relative overflow-x-auto", (stickyHeader || maxHeight) && "overflow-y-auto", framed && "rounded-xl border border-line bg-surface shadow-sm", containerClassName)}
      style={stickyHeader || maxHeight ? { maxHeight: maxHeight ?? "70vh" } : undefined}
    >
      <table className={cn("tbl", className)} data-dense={dense || undefined} data-sticky={stickyHeader || undefined}>
        {children}
      </table>
    </div>
  );
}

/** Card with an optional toolbar row on top and footer (pagination) at the bottom. Put <Table> inside. */
export function TableCard({
  toolbar,
  footer,
  className,
  children,
}: {
  toolbar?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("rounded-xl border border-line bg-surface shadow-sm", className)}>
      {toolbar && <div className="border-b border-line-soft p-3 sm:px-4">{toolbar}</div>}
      {children}
      {footer}
    </div>
  );
}

export function THead({ children }: { children: React.ReactNode }) {
  return <thead>{children}</thead>;
}

export function TBody({ children }: { children: React.ReactNode }) {
  return <tbody>{children}</tbody>;
}

export function TR({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={className} {...props} />;
}

type Align = "left" | "right" | "center";

export function TH({ className, align, numeric, ...props }: ThHTMLAttributes<HTMLTableCellElement> & { align?: Align; numeric?: boolean }) {
  return <th data-align={numeric ? "right" : align} className={cn(className)} {...props} />;
}

export function TD({ className, align, numeric, ...props }: TdHTMLAttributes<HTMLTableCellElement> & { align?: Align; numeric?: boolean }) {
  return <td data-align={numeric ? "right" : align} className={cn(className)} {...props} />;
}

export function EmptyRow({
  cols,
  children = "Nothing to show.",
  title,
  icon,
  action,
}: {
  cols: number;
  /** the message (kept for existing callers) */
  children?: React.ReactNode;
  /** optional bold heading above the message */
  title?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <tr>
      <td colSpan={cols} className="!p-0">
        <EmptyState compact icon={icon} title={title ?? children} description={title ? children : undefined} action={action} />
      </td>
    </tr>
  );
}
