import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/** Shared look for text-like controls (no height: Input/Select set 38px, Textarea grows). */
export const fieldClass =
  "block w-full rounded-lg border border-line-strong bg-surface px-3 text-body text-ink shadow-xs transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-stone-400 hover:border-stone-400 focus:border-brand-500 focus:outline-none focus:ring-[3px] focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-500 read-only:bg-stone-50";
export const fieldInvalidClass = "border-danger/70 hover:border-danger focus:border-danger focus:ring-danger/20";

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "prefix"> & {
  invalid?: boolean;
  /** icon element shown inside the left edge, e.g. <Search size={16} /> */
  leadingIcon?: React.ReactNode;
  /** text addon inside the left edge, e.g. "₹" */
  prefix?: React.ReactNode;
  /** text/element addon inside the right edge, e.g. "acres" or a toggle button */
  suffix?: React.ReactNode;
  /** with an adornment, `className` styles the wrapper (width etc.); this styles the <input> */
  inputClassName?: string;
};

export function Input({ className, invalid, leadingIcon, prefix, suffix, inputClassName, ...props }: InputProps) {
  if (!leadingIcon && !prefix && !suffix) {
    return <input aria-invalid={invalid || undefined} className={cn(/(^|\s)w-/.test(className ?? "") ? fieldClass.replace(" w-full", "") : fieldClass, "h-[38px] py-0", invalid && fieldInvalidClass, className)} {...props} />;
  }
  const disabled = props.disabled;
  return (
    <div
      className={cn(
        "group flex h-[38px] items-center rounded-lg border border-line-strong bg-surface text-body shadow-xs transition-[border-color,box-shadow] duration-150 hover:border-stone-400 focus-within:border-brand-500 focus-within:ring-[3px] focus-within:ring-brand-500/20",
        !/(^|\s)w-/.test(className ?? "") && "w-full",
        invalid && "border-danger/70 focus-within:border-danger focus-within:ring-danger/20",
        disabled && "bg-stone-100",
        className,
      )}
    >
      {leadingIcon && <span className="flex pl-3 text-faint [&_svg]:size-4">{leadingIcon}</span>}
      {prefix && <span className="pl-3 text-muted">{prefix}</span>}
      <input
        aria-invalid={invalid || undefined}
        className={cn(
          "h-full min-w-0 flex-1 rounded-lg bg-transparent px-3 text-ink placeholder:text-stone-400 focus:outline-none disabled:cursor-not-allowed disabled:text-stone-500",
          !!(leadingIcon || prefix) && "pl-2",
          !!suffix && "pr-2",
          inputClassName,
        )}
        {...props}
      />
      {suffix && <span className="flex items-center pr-3 text-muted">{suffix}</span>}
    </div>
  );
}
