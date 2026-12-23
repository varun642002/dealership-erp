"use client";

import { useActionState } from "react";
import { Trash2 } from "lucide-react";
import { Button, Select, SubmitButton } from "@/components/ui";
import { addSupplierProduct, removeSupplierProduct } from "@/app/(app)/procurement/actions";
import { FormError, type ActionState } from "./shared";

export function AddSupplierProduct({ supplierId, options }: { supplierId: number; options: { id: number; label: string }[] }) {
  const [state, action] = useActionState<ActionState, FormData>(addSupplierProduct, null);
  if (!options.length) return null;
  return (
    <form action={action} className="space-y-2 border-t border-line-soft bg-surface-2 px-4 py-3 sm:px-5">
      <input type="hidden" name="supplierId" value={supplierId} />
      <div className="flex flex-wrap items-center gap-2">
        <Select name="productId" aria-label="Product to add" defaultValue="" required className="min-w-0 max-w-sm flex-1">
          <option value="" disabled>
            Add a product this supplier provides...
          </option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </Select>
        <SubmitButton variant="secondary" pendingText="Adding...">
          Add
        </SubmitButton>
      </div>
      <FormError state={state} />
    </form>
  );
}

export function RemoveSupplierProduct({ supplierId, productId, name }: { supplierId: number; productId: number; name: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(removeSupplierProduct, null);
  return (
    <form
      action={action}
      className="inline"
      onSubmit={(e) => {
        if (!window.confirm(`Remove ${name} from this supplier?`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="supplierId" value={supplierId} />
      <input type="hidden" name="productId" value={productId} />
      <Button type="submit" variant="ghost" size="sm" iconOnly aria-label={`Remove ${name}`} title="Remove" disabled={pending} className="text-muted hover:text-danger-ink">
        <Trash2 size={15} />
      </Button>
      {state && !state.ok && state.error && (
        <span role="alert" className="ml-2 text-small text-danger-ink">
          {state.error}
        </span>
      )}
    </form>
  );
}
