"use server";

import { defineAction } from "@/lib/action";
import { appendEnquiryNote, createCustomer, createEnquiry, markEnquiryStatus, updateEnquiry } from "@/lib/crm";
import { enquiryCreateSchema, enquiryNoteSchema, enquiryStatusSchema, enquiryUpdateSchema } from "@/lib/crm/schemas";
import { UserError } from "@/lib/errors";
import { can } from "@/lib/permissions";

const REVALIDATE = ["/enquiries", "/followups", "/customers"];

export const createEnquiryAction = defineAction(
  "enquiries.manage",
  enquiryCreateSchema,
  ({ db, user, input, audit }) => {
    let customerId = input.customer_id;
    if (customerId === null) {
      if (!can(user.role, "customers.edit")) throw new UserError("You do not have permission to create customers.");
      customerId = createCustomer(
        db,
        {
          name: input.new_name ?? "",
          phone: input.new_phone ?? "",
          village: input.new_village,
          district: input.new_district,
          state: null,
          gstin: null,
          land_acres: null,
          crops: null,
          email: null,
          farmer_type: null,
          preferred_machinery: null,
        },
        { allowDuplicate: input.allowDuplicate },
      );
      audit({ action: "customer.create", entity: "customer", entityId: customerId, detail: { name: input.new_name, via: "enquiry" } });
    }
    const id = createEnquiry(db, {
      customer_id: customerId,
      product_id: input.product_id,
      source: input.source,
      budget: input.budget,
      assigned_to: input.assigned_to,
      notes: input.notes,
    });
    audit({ action: "enquiry.create", entity: "enquiry", entityId: id, detail: { customerId, productId: input.product_id, source: input.source } });
    return { id };
  },
  { revalidate: REVALIDATE },
);

export const updateEnquiryAction = defineAction(
  "enquiries.manage",
  enquiryUpdateSchema,
  ({ db, input, audit }) => {
    const { id, ...data } = input;
    updateEnquiry(db, id, data);
    audit({ action: "enquiry.update", entity: "enquiry", entityId: id, detail: data });
    return { id };
  },
  { revalidate: REVALIDATE },
);

export const changeEnquiryStatusAction = defineAction(
  "enquiries.manage",
  enquiryStatusSchema,
  ({ db, user, input, audit }) => {
    const r = markEnquiryStatus(db, input.id, input.status, user.id, { audit: false });
    audit({ action: "enquiry.status", entity: "enquiry", entityId: input.id, detail: { from: r.previous, to: input.status } });
    return { id: input.id };
  },
  { revalidate: REVALIDATE },
);

export const addEnquiryNoteAction = defineAction(
  "enquiries.manage",
  enquiryNoteSchema,
  ({ db, user, input, audit }) => {
    appendEnquiryNote(db, input.id, input.note, user.name);
    audit({ action: "enquiry.note", entity: "enquiry", entityId: input.id });
    return { id: input.id };
  },
  { revalidate: REVALIDATE },
);
