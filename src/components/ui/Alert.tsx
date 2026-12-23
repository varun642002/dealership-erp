import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { cn } from "@/lib/cn";

type AlertTone = "info" | "success" | "warning" | "danger";
const styles: Record<AlertTone, { box: string; icon: React.ReactNode }> = {
  info: { box: "border-info/25 bg-info-soft text-info-ink", icon: <Info size={16} /> },
  success: { box: "border-success/25 bg-success-soft text-success-ink", icon: <CheckCircle2 size={16} /> },
  warning: { box: "border-warning/30 bg-warning-soft text-warning-ink", icon: <AlertTriangle size={16} /> },
  danger: { box: "border-danger/25 bg-danger-soft text-danger-ink", icon: <XCircle size={16} /> },
};

export function Alert({
  tone = "info",
  title,
  children,
  icon,
  className,
}: {
  tone?: AlertTone;
  title?: React.ReactNode;
  children?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}) {
  const s = styles[tone];
  return (
    <div role={tone === "danger" || tone === "warning" ? "alert" : "status"} className={cn("flex gap-2.5 rounded-lg border px-3.5 py-2.5 text-body", s.box, className)}>
      <span className="mt-0.5 shrink-0">{icon ?? s.icon}</span>
      <div className="min-w-0">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={cn(!!title && "mt-0.5 opacity-90")}>{children}</div>}
      </div>
    </div>
  );
}

export const Callout = Alert;
