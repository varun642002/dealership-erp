"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { ProductForm, type CategoryOption, type ProductFormValues, type SupplierChoice } from "./ProductForm";

export function ProductEditor({
  product,
  categories,
  suppliers,
}: {
  product: ProductFormValues;
  categories: CategoryOption[];
  suppliers: SupplierChoice[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Pencil size={14} /> Edit
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Edit product" description="Update details, pricing, tax and stock thresholds." size="lg">
        <ProductForm product={product} categories={categories} suppliers={suppliers} onDone={() => setOpen(false)} />
      </Modal>
    </>
  );
}
