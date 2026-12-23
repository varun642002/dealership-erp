import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/cn";

export function FormField({
  label,
  htmlFor,
  error,
  hint,
  required,
  optional,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  /** adds a red asterisk (labels that already contain "*" are unaffected) */
  required?: boolean;
  /** adds a muted "optional" tag */
  optional?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="flex items-baseline gap-1 text-[13px] font-medium text-stone-700">
        {label}
        {required && <span aria-hidden className="text-danger">*</span>}
        {optional && <span className="text-label font-normal text-faint">optional</span>}
      </label>
      {children}
      {hint && !error && <p className="text-label text-muted">{hint}</p>}
      {error && (
        <p role="alert" className="flex items-start gap-1 text-label text-danger-ink">
          <AlertCircle size={13} className="mt-px shrink-0" aria-hidden />
          {error}
        </p>
      )}
    </div>
  );
}
