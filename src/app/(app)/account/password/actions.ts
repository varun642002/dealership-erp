"use server";

import { z } from "zod";
import { defineAction } from "@/lib/action";
import { createSession, hashPasswordSync, verifyPasswordSync } from "@/lib/auth";
import { get, run } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { zNewSecretText } from "@/lib/validation";

const changeSchema = z
  .object({
    oldCred: z.string().min(1, "Required"),
    newCred: zNewSecretText,
    repeatCred: z.string(),
  })
  .refine((v) => v.newCred === v.repeatCred, { path: ["repeatCred"], message: "Does not match" })
  .refine((v) => v.newCred !== v.oldCred, { path: ["newCred"], message: "Choose a different one" });

export const updateOwnCredential = defineAction(
  null,
  changeSchema,
  ({ db, user, input, audit }) => {
    const row = get<{ hash: string }>(db, "SELECT password_hash AS hash FROM users WHERE id = ?", user.id);
    if (!row || !verifyPasswordSync(input.oldCred, row.hash)) {
      throw new UserError("The current one you entered is wrong.", { oldCred: "Incorrect" });
    }
    run(
      db,
      "UPDATE users SET password_hash = ?, must_change_pw = 0, session_version = session_version + 1 WHERE id = ?",
      hashPasswordSync(input.newCred),
      user.id,
    );
    audit({ action: "auth.credential_change", entity: "user", entityId: user.id });
    return undefined;
  },
  {
    name: "auth.credential_change",
    allowMustChange: true,
    // Every other session of this user is now invalid; keep the current browser signed in with a fresh cookie.
    afterCommit: ({ user }) => createSession(user.id),
  },
);
