"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defineAction, type ActionResult } from "@/lib/action";
import { JOB_STATUSES, JOB_TYPES } from "@/lib/service/constants";
import { addPart, assignTechnician, changeStatus, createJob, removePart, setInspection, setLabour } from "@/lib/service/jobs";
import { zId, zOptId, zOptText, zReqText, zRupees } from "@/lib/validation";

function refresh() {
  revalidatePath("/service/jobs", "page");
  revalidatePath("/service/jobs/[id]", "page");
  revalidatePath("/service/due", "page");
}

/** Re-renders the job pages after a successful change (the dynamic route needs the `page` type). */
function refreshing<A extends unknown[], T>(action: (...args: A) => Promise<ActionResult<T>>) {
  return async (...args: A): Promise<ActionResult<T>> => {
    const res = await action(...args);
    if (res.ok) refresh();
    return res;
  };
}

const createSchema = z.object({
  customerId: zId,
  machineUnitId: zOptId,
  machineModel: zOptText(120),
  registrationNo: zOptText(60),
  complaint: zReqText(1000),
  type: z.enum(JOB_TYPES),
  technicianId: zOptId,
});

const create = defineAction(
  "service.manage",
  createSchema,
  ({ db, user, input, audit }) => createJob(db, input, { userId: user.id, audit }),
  { name: "service.create" },
);
export const createJobAction = refreshing(create);

const statusSchema = z.object({ id: zId, to: z.enum(JOB_STATUSES), note: zOptText(300) });
const status = defineAction(
  "service.manage",
  statusSchema,
  ({ db, user, input, audit }) => changeStatus(db, input, { userId: user.id, audit }),
  { name: "service.status" },
);
export const changeStatusAction = refreshing(status);

const inspectionSchema = z.object({ id: zId, details: zOptText(2000) });
const inspection = defineAction(
  "service.manage",
  inspectionSchema,
  ({ db, user, input, audit }) => {
    setInspection(db, input, { userId: user.id, audit });
  },
  { name: "service.inspection" },
);
export const saveInspectionAction = refreshing(inspection);

const labourSchema = z.object({ id: zId, labour: zRupees });
const labour = defineAction(
  "service.manage",
  labourSchema,
  ({ db, user, input, audit }) => setLabour(db, input, { userId: user.id, audit }),
  { name: "service.labour" },
);
export const saveLabourAction = refreshing(labour);

const assignSchema = z.object({ id: zId, technicianId: zOptId });
const assign = defineAction(
  "service.manage",
  assignSchema,
  ({ db, user, input, audit }) => {
    assignTechnician(db, input, { userId: user.id, audit });
  },
  { name: "service.assign" },
);
export const assignTechnicianAction = refreshing(assign);

const addPartSchema = z.object({ jobId: zId, productId: zId, qty: z.coerce.number().int("Whole number").positive("Enter a quantity") });
const addPartDef = defineAction(
  "service.manage",
  addPartSchema,
  ({ db, user, input, audit }) => addPart(db, input, { userId: user.id, audit }),
  { name: "service.part_add" },
);
export const addPartAction = refreshing(addPartDef);

const removePartSchema = z.object({ jobId: zId, partId: zId });
const removePartDef = defineAction(
  "service.manage",
  removePartSchema,
  ({ db, user, input, audit }) => removePart(db, input, { userId: user.id, audit }),
  { name: "service.part_remove" },
);
export const removePartAction = refreshing(removePartDef);
