"use server";

import { z } from "zod";
import { defineAction } from "@/lib/action";
import { hashPasswordSync } from "@/lib/auth";
import { get, run, type DB } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { ROLES } from "@/lib/permissions";
import { zId, zNewSecretText, zReqText } from "@/lib/validation";

const REVALIDATE = ["/admin/users"];

function activeAdminCountExcluding(db: DB, id: number): number {
  return get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1 AND id <> ?", id)?.n ?? 0;
}

const createSchema = z.object({
  name: zReqText(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(120),
  role: z.enum(ROLES),
  initialCred: zNewSecretText,
});

export const createUser = defineAction(
  "users.manage",
  createSchema,
  ({ db, input, audit }) => {
    if (get(db, "SELECT 1 AS x FROM users WHERE email = ?", input.email)) {
      throw new UserError("A user with this email already exists.", Object.fromEntries([["email", "Already in use"]]));
    }
    const { lastInsertRowid } = run(
      db,
      "INSERT INTO users(name, email, password_hash, role, must_change_pw) VALUES(?,?,?,?,1)",
      input.name,
      input.email,
      hashPasswordSync(input.initialCred),
      input.role,
    );
    audit({ action: "user.create", entity: "user", entityId: lastInsertRowid, detail: { name: input.name, email: input.email, role: input.role } });
    return { id: lastInsertRowid };
  },
  { revalidate: REVALIDATE },
);

const updateSchema = z.object({
  id: zId,
  name: zReqText(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(120),
  role: z.enum(ROLES),
});

export const updateUser = defineAction(
  "users.manage",
  updateSchema,
  ({ db, user, input, audit }) => {
    const before = get<{ name: string; email: string; role: string }>(db, "SELECT name, email, role FROM users WHERE id = ?", input.id);
    if (!before) throw new UserError("User not found.");
    if (get(db, "SELECT 1 AS x FROM users WHERE email = ? AND id <> ?", input.email, input.id)) {
      throw new UserError("A user with this email already exists.", Object.fromEntries([["email", "Already in use"]]));
    }
    if (before.role === "admin" && input.role !== "admin" && activeAdminCountExcluding(db, input.id) === 0) {
      throw new UserError("At least one active administrator is required.");
    }
    if (input.id === user.id && input.role !== before.role) throw new UserError("You cannot change your own role.");
    run(db, "UPDATE users SET name = ?, email = ?, role = ? WHERE id = ?", input.name, input.email, input.role, input.id);
    audit({ action: "user.update", entity: "user", entityId: input.id, detail: { before, after: { name: input.name, email: input.email, role: input.role } } });
    return undefined;
  },
  { revalidate: REVALIDATE },
);

const resetSchema = z.object({ id: zId, initialCred: zNewSecretText });

export const resetUserCredential = defineAction(
  "users.manage",
  resetSchema,
  ({ db, input, audit }) => {
    const r = run(
      db,
      "UPDATE users SET password_hash = ?, must_change_pw = 1, failed_logins = 0, locked_until = NULL, session_version = session_version + 1 WHERE id = ?",
      hashPasswordSync(input.initialCred),
      input.id,
    );
    if (r.changes === 0) throw new UserError("User not found.");
    audit({ action: "user.reset_password", entity: "user", entityId: input.id });
    return undefined;
  },
  { revalidate: REVALIDATE },
);

const activeSchema = z.object({ id: zId, active: z.coerce.boolean() });

export const setUserActive = defineAction(
  "users.manage",
  activeSchema,
  ({ db, user, input, audit }) => {
    if (!input.active) {
      if (input.id === user.id) throw new UserError("You cannot deactivate your own account.");
      const target = get<{ role: string }>(db, "SELECT role FROM users WHERE id = ?", input.id);
      if (target?.role === "admin" && activeAdminCountExcluding(db, input.id) === 0) {
        throw new UserError("At least one active administrator is required.");
      }
    }
    const r = run(
      db,
      "UPDATE users SET active = ?, session_version = session_version + ? WHERE id = ?",
      input.active ? 1 : 0,
      input.active ? 0 : 1,
      input.id,
    );
    if (r.changes === 0) throw new UserError("User not found.");
    audit({ action: input.active ? "user.activate" : "user.deactivate", entity: "user", entityId: input.id });
    return undefined;
  },
  { revalidate: REVALIDATE },
);
