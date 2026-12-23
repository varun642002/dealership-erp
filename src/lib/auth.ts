import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import { cookies } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { get, getDb } from "@/lib/db";
import { can, type Perm, type Role } from "@/lib/permissions";

export const SESSION_COOKIE = "erp_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MINUTES = 5;

export type SessionUser = {
  id: number;
  name: string;
  email: string;
  role: Role;
  mustChangePw: boolean;
};

let cachedKey: string | undefined;
/** HMAC key. Order: AUTH_SECRET env -> a random 32-byte key generated once and persisted in data/.auth-key (all modes). */
function signingKey(): string {
  if (cachedKey) return cachedKey;
  const env = process.env.AUTH_SECRET;
  if (env && env.length >= 16) return (cachedKey = env);
  const file = path.join(process.cwd(), "data", ".auth-key");
  const read = () => {
    try {
      const k = fs.readFileSync(file, "utf8").trim();
      return k.length >= 32 ? k : undefined;
    } catch {
      return undefined;
    }
  };
  let key = read();
  if (!key) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const fresh = crypto.randomBytes(32).toString("hex");
    try {
      fs.writeFileSync(file, fresh, { mode: 0o600, flag: "wx" });
      key = fresh;
    } catch {
      key = read(); // another process or module instance created it first
      if (!key) {
        fs.writeFileSync(file, fresh, { mode: 0o600 }); // existing file was empty or too short
        key = fresh;
      }
    }
  }
  return (cachedKey = key);
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** Sync variants for use inside defineAction handlers (which must be synchronous). */
export function hashPasswordSync(plain: string): string {
  return bcrypt.hashSync(plain, 10);
}

export function verifyPasswordSync(plain: string, hash: string): boolean {
  return bcrypt.compareSync(plain, hash);
}

function sign(payload: string): string {
  return crypto.createHmac("sha256", signingKey()).update(payload).digest("base64url");
}

/** Cookie format: userId.sessionVersion.expiry.HMAC. Bumping users.session_version invalidates every earlier cookie. */
export function makeSessionToken(userId: number, version = 0, now = Date.now()): { token: string; expires: number } {
  const expires = now + SESSION_TTL_MS;
  const payload = `${userId}.${version}.${expires}`;
  return { token: `${payload}.${sign(payload)}`, expires };
}

/** Returns the user id and session version if the token is well-formed, correctly signed and unexpired. */
export function verifySessionToken(token: string | undefined, now = Date.now()): { id: number; version: number } | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [id, ver, exp, sig] = parts;
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(`${id}.${ver}.${exp}`));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  if (!/^\d+$/.test(id) || !/^\d+$/.test(ver) || !/^\d+$/.test(exp) || Number(exp) < now) return null;
  return { id: Number(id), version: Number(ver) };
}

/** Server action / route handler only (sets a cookie). Signs the user's current session_version. */
export async function createSession(userId: number): Promise<void> {
  const row = get<{ session_version: number }>(getDb(), "SELECT session_version FROM users WHERE id = ?", userId);
  const { token, expires } = makeSessionToken(userId, row?.session_version ?? 0);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.ERP_INSECURE_COOKIES !== "1",
    path: "/",
    expires: new Date(expires),
  });
}

export async function destroySession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

type UserRow = { id: number; name: string; email: string; role: Role; must_change_pw: number; session_version: number };

/** Current user, reloaded from the DB once per request (so deactivation/role changes apply immediately). */
export const getSession = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const parsed = verifySessionToken(token);
  if (parsed === null) return null;
  const u = get<UserRow>(
    getDb(),
    "SELECT id, name, email, role, must_change_pw, session_version FROM users WHERE id = ? AND active = 1",
    parsed.id,
  );
  if (!u || u.session_version !== parsed.version) return null;
  return { id: u.id, name: u.name, email: u.email, role: u.role, mustChangePw: u.must_change_pw === 1 };
});

/** Redirects to /login if signed out, and to /account/password if a password change is pending. */
export async function requireUser(opts: { allowMustChange?: boolean } = {}): Promise<SessionUser> {
  const user = await getSession();
  if (!user) redirect("/login");
  if (user.mustChangePw && !opts.allowMustChange) redirect("/account/password");
  return user;
}

/** First line of every page, route handler and (non-defineAction) server action. Signed-out -> /login, lacking perm -> 403. */
export async function requirePerm(perm: Perm): Promise<SessionUser> {
  const user = await requireUser();
  if (!can(user.role, perm)) forbidden();
  return user;
}
