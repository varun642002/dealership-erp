"use server";

import { defineAction } from "@/lib/action";
import { createCustomer, updateCustomer } from "@/lib/crm";
import { customerCreateSchema, customerUpdateSchema } from "@/lib/crm/schemas";

export const createCustomerAction = defineAction(
  "customers.edit",
  customerCreateSchema,
  ({ db, input, audit }) => {
    const { allowDuplicate, ...data } = input;
    const id = createCustomer(db, data, { allowDuplicate });
    audit({ action: "customer.create", entity: "customer", entityId: id, detail: { name: data.name, phone: data.phone } });
    return { id };
  },
  { revalidate: ["/customers"] },
);

export const updateCustomerAction = defineAction(
  "customers.edit",
  customerUpdateSchema,
  ({ db, input, audit }) => {
    const { id, allowDuplicate, ...data } = input;
    updateCustomer(db, id, data, { allowDuplicate });
    audit({ action: "customer.update", entity: "customer", entityId: id, detail: data });
    return { id };
  },
  { revalidate: ["/customers"] },
);
