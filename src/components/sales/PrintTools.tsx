"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui";

export function PrintButton({ label = "Print" }: { label?: string }) {
  return (
    <Button type="button" variant="secondary" onClick={() => window.print()}>
      <Printer size={16} />
      {label}
    </Button>
  );
}

/** Hides the app chrome (sidebar/top bar) while printing a document page. */
export function PrintStyles() {
  return (
    <style>{`
@media print {
  aside, header, nav { display: none !important; }
  body { background: #fff !important; }
  main { padding: 0 !important; }
  .print-doc { border: 0 !important; box-shadow: none !important; max-width: none !important; }
  @page { margin: 12mm; }
}`}</style>
  );
}
