import type { ButtonHTMLAttributes } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { Spinner } from "./Spinner";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost" | "soft";
export type ButtonSize = "sm" | "md" | "lg";
type Variant = ButtonVariant;
type Size = ButtonSize;

const base =
  "inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out focus:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-500/35 focus-visible:ring-offset-1 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-55 aria-busy:cursor-progress [&_svg]:shrink-0";
const variants: Record<Variant, string> = {
  primary: "bg-brand-600 text-white shadow-sm hover:bg-brand-700 active:bg-brand-800",
  secondary: "border border-line-strong bg-surface text-stone-800 shadow-xs hover:border-stone-400 hover:bg-stone-50",
  danger: "bg-danger text-white shadow-sm hover:bg-danger-ink",
  ghost: "text-stone-700 hover:bg-stone-100 active:bg-stone-200",
  soft: "bg-brand-50 text-brand-800 hover:bg-brand-100",
};
const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-[13px]",
  md: "h-[38px] px-4 text-body",
  lg: "h-11 px-5 text-[15px]",
};
const iconSizes: Record<Size, string> = { sm: "size-8", md: "size-[38px]", lg: "size-11" };

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string, iconOnly = false) {
  return cn(base, variants[variant], iconOnly ? iconSizes[size] : sizes[size], className);
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  loading = false,
  iconOnly = false,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  /** shows a spinner and disables the button */
  loading?: boolean;
  /** square button for a single icon; always pass aria-label */
  iconOnly?: boolean;
}) {
  return (
    <button
      type={type}
      className={buttonClass(variant, size, className, iconOnly)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  className,
  iconOnly = false,
  children,
  ...rest
}: {
  href: string;
  variant?: Variant;
  size?: Size;
  className?: string;
  iconOnly?: boolean;
  children: React.ReactNode;
  prefetch?: boolean;
  target?: string;
  rel?: string;
  title?: string;
  "aria-label"?: string;
}) {
  return (
    <Link href={href} className={buttonClass(variant, size, className, iconOnly)} {...rest}>
      {children}
    </Link>
  );
}
