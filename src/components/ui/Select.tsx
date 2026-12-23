import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { fieldClass } from "./Input";

export function Select({ className, invalid, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return <select className={cn(fieldClass, invalid && "border-red-400", className)} {...props} />;
}
