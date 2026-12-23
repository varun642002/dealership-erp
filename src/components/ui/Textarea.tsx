import type { TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { fieldClass, fieldInvalidClass } from "./Input";

export function Textarea({ className, invalid, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return <textarea rows={3} aria-invalid={invalid || undefined} className={cn(fieldClass, "min-h-[76px] py-2.5", invalid && fieldInvalidClass, className)} {...props} />;
}
