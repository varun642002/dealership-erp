import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { fieldClass, fieldInvalidClass } from "./Input";

export function Select({ className, invalid, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return (
    <select
      aria-invalid={invalid || undefined}
      className={cn(/(^|\s)w-/.test(className ?? "") ? fieldClass.replace(" w-full", "") : fieldClass, "select-chevron h-[38px] cursor-pointer py-0 pr-9", invalid && fieldInvalidClass, className)}
      {...props}
    />
  );
}
