"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { audit } from "@/lib/audit";
import {
  LOCKOUT_MINUTES,
  MAX_FAILED_LOGINS,
  createSession,
  destroySession,
  getSession,
  hashPasswordSync,
  verifyPassword,
} from "@/lib/auth";
import { get, getDb, run, withTransaction, type DB } from "@/lib/db";
import { GENERIC_LOGIN_ERROR, createThrottle, safeNext } from "@/lib/login-guard";

export type LoginState = { error?: string } | null;

type LoginRow = { id: number; name: string; hash: string; active: number };

// Burns the same CPU time when the email is unknown or the account is locked (avoids enumeration by timing).
const DUMMY_HASH = hashPasswordSync(randomUUID());

// Per-email attempt throttle (known and unknown emails alike): 10 attempts / 15 minutes. In-memory, per server process.
const attempts = createThrottle(10, 15 * 60_000);

function lockAccount(db: DB, userId: number): void {
  const until = new Date(Date.now() + LOCKOUT_MINUTES * 60000).toISOString();
  run(db, "UPDATE users SET failed_logins = 0, locked_until = ? WHERE id = ?", until, userId);
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const typed = String(formData.get("pw") ?? "");
  const next = safeNext(formData.get("next"));
  const generic = GENERIC_LOGIN_ERROR;
  if (!email || !typed) return { error: "Enter your email and your login credentials." };

  const db = getDb();
  const key = email.slice(0, 254);
  if (!attempts.hit(key)) {
    await verifyPassword(typed, DUMMY_HASH);
    return { error: generic };
  }

  const user = get<LoginRow>(db, "SELECT id, name, password_hash AS hash, active FROM users WHERE email = ?", email);

  if (!user) {
    await verifyPassword(typed, DUMMY_HASH);
    audit(db, { action: "auth.login_failed", entity: "user", detail: { email: email.slice(0, 80) } });
    return { error: generic };
  }

  // Count the attempt atomically BEFORE checking the password, so parallel guesses cannot outrun the lockout.
  // The UPDATE matches nothing while the account is locked.
  const counted = get<{ failed_logins: number }>(
    db,
    "UPDATE users SET failed_logins = failed_logins + 1 WHERE id = ? AND (locked_until IS NULL OR locked_until <= ?) RETURNING failed_logins",
    user.id,
    new Date().toISOString(),
  );
  if (!counted) {
    await verifyPassword(typed, DUMMY_HASH);
    return { error: generic };
  }
  const fails = counted.failed_logins;
  if (fails > MAX_FAILED_LOGINS) {
    lockAccount(db, user.id);
    await verifyPassword(typed, DUMMY_HASH);
    return { error: generic };
  }

  const ok = await verifyPassword(typed, user.hash);
  if (!ok || !user.active) {
    withTransaction(db, () => {
      if (fails >= MAX_FAILED_LOGINS) lockAccount(db, user.id);
      audit(db, {
        userId: user.id,
        userName: user.name,
        action: "auth.login_failed",
        entity: "user",
        entityId: user.id,
        detail: { reason: user.active ? "bad_credentials" : "inactive", attempts: fails },
      });
    });
    return { error: generic };
  }

  attempts.clear(key);
  withTransaction(db, () => {
    run(db, "UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = ? WHERE id = ?", new Date().toISOString(), user.id);
    audit(db, { userId: user.id, userName: user.name, action: "auth.login", entity: "user", entityId: user.id });
  });
  await createSession(user.id);
  redirect(next);
}

export async function logout(): Promise<void> {
  const user = await getSession();
  if (user) {
    const db = getDb();
    withTransaction(db, () => {
      run(db, "UPDATE users SET session_version = session_version + 1 WHERE id = ?", user.id);
      audit(db, { userId: user.id, userName: user.name, action: "auth.logout", entity: "user", entityId: user.id });
    });
  }
  await destroySession();
  redirect("/login");
}
