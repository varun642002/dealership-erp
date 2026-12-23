import { Alert, Button } from "@/components/ui";
import { cn } from "@/lib/cn";

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return <Alert tone="danger">{message}</Alert>;
}

export function PendingButton({
  pending,
  children,
  pendingText = "Saving...",
  variant = "primary",
  size = "md",
  className,
}: {
  pending: boolean;
  children: React.ReactNode;
  pendingText?: string;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <Button type="submit" variant={variant} size={size} loading={pending} className={className}>
      {pending ? pendingText : children}
    </Button>
  );
}

/** Sticky bottom bar holding a form's Cancel / Save buttons. */
export function StickyActions({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "sticky bottom-3 z-10 flex flex-wrap items-center justify-end gap-2 rounded-xl border border-line bg-surface/95 px-4 py-3 shadow-md backdrop-blur",
        className,
      )}
    >
      {children}
    </div>
  );
}
