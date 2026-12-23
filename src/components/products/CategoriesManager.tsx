"use client";

import { useState } from "react";
import Link from "next/link";
import { Pencil, Plus } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyRow, FormField, Input, Modal, Select, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { createCategoryAction, renameCategoryAction } from "@/app/(app)/products/actions";
import { ActionForm } from "@/components/inventory/ActionForm";
import { FormError } from "@/components/inventory/FormMessage";

export type CategoryData = { id: number; name: string; kind: "machine" | "part"; products: number };

function CategoryForm({ category, onDone }: { category?: CategoryData; onDone: () => void }) {
  return (
    <ActionForm action={category ? renameCategoryAction : createCategoryAction} onSuccess={onDone} className="space-y-4">
      {({ state, pending, fe }) => (
        <>
          {category && <input type="hidden" name="id" value={category.id} />}
          <FormField label="Category name" htmlFor="c-name" error={fe?.name}>
            <Input id="c-name" name="name" required maxLength={60} defaultValue={category?.name} invalid={!!fe?.name} autoFocus />
          </FormField>
          {!category && (
            <FormField label="Type" htmlFor="c-kind" error={fe?.kind}>
              <Select id="c-kind" name="kind" defaultValue="machine">
                <option value="machine">Machinery</option>
                <option value="part">Spare parts</option>
              </Select>
            </FormField>
          )}
          <FormError state={state} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onDone}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving..." : category ? "Rename" : "Add category"}
            </Button>
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function CategoriesManager({ categories, canEdit }: { categories: CategoryData[]; canEdit: boolean }) {
  const [mode, setMode] = useState<"add" | CategoryData | null>(null);
  const close = () => setMode(null);

  return (
    <Card>
      <CardHeader
        title={`Categories (${categories.length})`}
        actions={
          canEdit && (
            <Button size="sm" onClick={() => setMode("add")}>
              <Plus size={14} /> Add category
            </Button>
          )
        }
      />
      <Table>
        <THead>
          <tr>
            <TH>Name</TH>
            <TH>Type</TH>
            <TH className="text-right">Products</TH>
            {canEdit && <TH />}
          </tr>
        </THead>
        <TBody>
          {categories.length === 0 && <EmptyRow cols={canEdit ? 4 : 3}>No categories yet.</EmptyRow>}
          {categories.map((c) => (
            <TR key={c.id}>
              <TD className="font-medium text-stone-900">
                <Link href={`/products?category=${c.id}`} className="hover:text-brand-700">
                  {c.name}
                </Link>
              </TD>
              <TD>
                <Badge tone={c.kind === "machine" ? "earth" : "blue"}>{c.kind === "machine" ? "Machinery" : "Spare parts"}</Badge>
              </TD>
              <TD className="text-right tabular-nums">{c.products}</TD>
              {canEdit && (
                <TD className="text-right">
                  <Button variant="ghost" size="sm" onClick={() => setMode(c)} aria-label={`Rename ${c.name}`}>
                    <Pencil size={14} />
                  </Button>
                </TD>
              )}
            </TR>
          ))}
        </TBody>
      </Table>
      <Modal open={mode !== null} onClose={close} title={mode === "add" ? "Add category" : "Rename category"}>
        {mode !== null && <CategoryForm category={mode === "add" ? undefined : mode} onDone={close} />}
      </Modal>
    </Card>
  );
}
