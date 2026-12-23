"use server";

import { defineAction } from "@/lib/action";
import {
  addMachineUnit,
  addUnitSchema,
  categorySchema,
  createCategory,
  createProduct,
  createProductSchema,
  renameCategory,
  renameCategorySchema,
  updateMachineUnit,
  updateProduct,
  updateProductSchema,
  updateUnitSchema,
} from "@/lib/products";

export const createProductAction = defineAction(
  "catalog.edit",
  createProductSchema,
  ({ db, user, input, audit }) => {
    const { id } = createProduct(db, input, user.id);
    audit({ action: "product.create", entity: "product", entityId: id, detail: { sku: input.sku, name: input.name, openingStock: input.openingStock } });
    return { id };
  },
  { revalidate: ["/products", "/inventory/stock"] },
);

export const updateProductAction = defineAction(
  "catalog.edit",
  updateProductSchema,
  ({ db, input, audit }) => {
    const { before } = updateProduct(db, input);
    audit({
      action: "product.update",
      entity: "product",
      entityId: input.id,
      detail: { before, after: { sku: input.sku, name: input.name, basePrice: input.basePrice, purchasePrice: input.purchasePrice, active: input.active } },
    });
    return { id: input.id };
  },
  { revalidate: ["/products", "/inventory/stock", "/inventory/low-stock"] },
);

export const createCategoryAction = defineAction(
  "catalog.edit",
  categorySchema,
  ({ db, input, audit }) => {
    const { id } = createCategory(db, input.name, input.kind);
    audit({ action: "category.create", entity: "category", entityId: id, detail: input });
    return { id };
  },
  { revalidate: ["/products", "/products/categories"] },
);

export const renameCategoryAction = defineAction(
  "catalog.edit",
  renameCategorySchema,
  ({ db, input, audit }) => {
    const { before } = renameCategory(db, input.id, input.name);
    audit({ action: "category.rename", entity: "category", entityId: input.id, detail: { before, after: input.name } });
  },
  { revalidate: ["/products", "/products/categories"] },
);

export const addUnitAction = defineAction(
  "catalog.edit",
  addUnitSchema,
  ({ db, user, input, audit }) => {
    const { id } = addMachineUnit(db, input, user.id);
    audit({ action: "machine_unit.add", entity: "machine_unit", entityId: id, detail: { productId: input.productId, chassisNo: input.chassisNo } });
  },
  { revalidate: ["/products", "/inventory/stock"] },
);

export const updateUnitAction = defineAction(
  "catalog.edit",
  updateUnitSchema,
  ({ db, input, audit }) => {
    updateMachineUnit(db, input);
    audit({ action: "machine_unit.update", entity: "machine_unit", entityId: input.id, detail: { chassisNo: input.chassisNo } });
  },
  { revalidate: ["/products"] },
);
