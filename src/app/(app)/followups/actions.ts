"use server";

import { defineAction } from "@/lib/action";
import { addFollowup, deleteFollowup, setFollowupDone } from "@/lib/crm";
import { followupAddSchema, followupDoneSchema, followupIdSchema } from "@/lib/crm/schemas";

const REVALIDATE = ["/followups", "/enquiries"];

export const addFollowupAction = defineAction(
  "enquiries.manage",
  followupAddSchema,
  ({ db, user, input, audit }) => {
    const id = addFollowup(db, input.enquiry_id, input.due_date, input.note, user.id);
    audit({ action: "followup.create", entity: "enquiry", entityId: input.enquiry_id, detail: { followupId: id, due: input.due_date } });
    return { id };
  },
  { revalidate: REVALIDATE },
);

export const setFollowupDoneAction = defineAction(
  "enquiries.manage",
  followupDoneSchema,
  ({ db, input, audit }) => {
    const enquiryId = setFollowupDone(db, input.id, input.done);
    audit({ action: input.done ? "followup.done" : "followup.reopen", entity: "enquiry", entityId: enquiryId, detail: { followupId: input.id } });
    return { id: input.id };
  },
  { revalidate: REVALIDATE },
);

export const deleteFollowupAction = defineAction(
  "enquiries.manage",
  followupIdSchema,
  ({ db, input, audit }) => {
    const enquiryId = deleteFollowup(db, input.id);
    audit({ action: "followup.delete", entity: "enquiry", entityId: enquiryId, detail: { followupId: input.id } });
    return { id: input.id };
  },
  { revalidate: REVALIDATE },
);
