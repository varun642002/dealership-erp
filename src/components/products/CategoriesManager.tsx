"use client";

import { useState } from "react";
import Link from "next/link";
import { Pencil, Plus, Tags } from "lucide-react";
import { Badge, Button, EmptyState, FormField, Input, Modal, Select, Table, TableCard, TBody, TD, TH, THead, TR, Toolbar } from "@/components/ui";
import { createCategoryAction, renameCategoryAction } from "@/app/(app)/products/actions";
import { ActionForm } from "@/components/inventory/ActionForm";
import { FormActions } from "@/components/inventory/FormActions";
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
          <FormActions variant="modal">
            <Button variant="secondary" onClick={onDone}>
              Cancel
            </Button>
            <Button type="submit" loading={pending}>
              {pending ? "Saving..." : category ? "Rename" : "Add category"}
            </Button>
          </FormActions>
        </>
      )}
    </ActionForm>
  );
}

export function CategoriesManager({ categories, canEdit }: { categories: CategoryData[]; canEdit: boolean }) {
  const [mode, setMode] = useState<"add" | CategoryData | null>(null);
  const close = () => setMode(null);

  return (
    <>
      <TableCard
        toolbar={
          <Toolbar className="justify-between">
            <div>
              <h2 className="text-section text-ink">Categories ({categories.length})</h2>
              <p className="text-small text-muted">Select a category to see its products.</p>
            </div>
            {canEdit && (
              <Button size="sm" onClick={() => setMode("add")}>
                <Plus size={14} /> Add category
              </Button>
            )}
          </Toolbar>
        }
      >
        {categories.length === 0 ? (
          <EmptyState
            icon={<Tags />}
            title="No categories yet"
            description="Categories group machinery and spare parts for browsing, quotations and reports."
            action={
              canEdit ? (
                <Button size="sm" onClick={() => setMode("add")}>
                  <Plus size={14} /> Add category
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Name</TH>
                <TH>Type</TH>
                <TH numeric>Products</TH>
                {canEdit && <TH />}
              </tr>
            </THead>
            <TBody>
              {categories.map((c) => (
                <TR key={c.id}>
                  <TD className="font-medium text-ink">
                    <Link href={`/products?category=${c.id}`} className="hover:text-brand-700">
                      {c.name}
                    </Link>
                  </TD>
                  <TD>
                    <Badge tone={c.kind === "machine" ? "earth" : "info"} dot={false}>{c.kind === "machine" ? "Machinery" : "Spare parts"}</Badge>
                  </TD>
                  <TD numeric>{c.products}</TD>
                  {canEdit && (
                    <TD numeric>
                      <Button variant="ghost" size="sm" iconOnly onClick={() => setMode(c)} aria-label={`Rename ${c.name}`}>
                        <Pencil size={14} />
                      </Button>
                    </TD>
                  )}
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </TableCard>
      <Modal open={mode !== null} onClose={close} title={mode === "add" ? "Add category" : "Rename category"} size="sm">
        {mode !== null && <CategoryForm category={mode === "add" ? undefined : mode} onDone={close} />}
      </Modal>
    </>
  );
}
