import "server-only";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, type AuditEntry } from "@/lib/audit";
import { getSession, type SessionUser } from "@/lib/auth";
import { getDb, withTransaction, type DB } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { can, type Perm } from "@/lib/permissions";

export type ActionResult<T = undefined> = {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  data?: T;
};

export type ActionCtx<S extends z.ZodType> = {
  /** The one shared connection, already inside BEGIN. Never open your own transaction. */
  db: DB;
  user: SessionUser;
  input: z.output<S>;
  /** Write an audit row now (inside the transaction). If you never call it, a default row is written. */
  audit: (entry: Omit<AuditEntry, "userId" | "userName">) => void;
};

export type ActionOptions = {
  /** audit action name for the default row (defaults to the perm) */
  name?: string;
  /** let users with a pending forced password change through */
  allowMustChange?: boolean;
  /** paths to revalidate after a successful commit, e.g. ["/admin/users"] */
  revalidate?: string[];
  /** runs after a successful commit (may be async), e.g. to re-issue the session cookie */
  afterCommit?: (ctx: { user: SessionUser }) => void | Promise<void>;
};

export type Action<S extends z.ZodType, T> = {
  (input: z.input<S> | FormData): Promise<ActionResult<T>>;
  (prev: unknown, formData: FormData): Promise<ActionResult<T>>;
};

function formDataToObject(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of new Set(fd.keys())) {
    if (key.startsWith("$ACTION")) continue;
    const values = fd.getAll(key).filter((v) => typeof v === "string");
    out[key] = values.length > 1 ? values : values[0];
  }
  return out;
}

function issuesToFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

/**
 * Build a server action. Order: auth -> permission -> zod validation -> handler in a DB transaction -> audit.
 * `perm` = null means "any signed-in user". Callable as action(input), action(formData) or action(prevState, formData)
 * (so it works with useActionState). The handler MUST be synchronous (node:sqlite is synchronous; an open transaction
 * across an await would swallow other requests' writes). It returns data (T) or throws UserError to roll back with a message.
 */
export function defineAction<S extends z.ZodType, T = undefined>(
  perm: Perm | null,
  schema: S,
  handler: (ctx: ActionCtx<S>) => T,
  options: ActionOptions = {},
): Action<S, T> {
  async function execute(...args: unknown[]): Promise<ActionResult<T>> {
    const raw = args.length >= 2 && args[1] instanceof FormData ? args[1] : args[0];
    try {
      const user = await getSession();
      if (!user) return { ok: false, error: "Your session has expired. Please sign in again." };
      if (user.mustChangePw && !options.allowMustChange) return { ok: false, error: "Please change your password first." };
      if (perm && !can(user.role, perm)) return { ok: false, error: "You do not have permission to do this." };

      const parsed = schema.safeParse(raw instanceof FormData ? formDataToObject(raw) : raw);
      if (!parsed.success) {
        return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: issuesToFieldErrors(parsed.error) };
      }

      const db = getDb();
      const result = withTransaction(db, () => {
        let audited = false;
        const ctx: ActionCtx<S> = {
          db,
          user,
          input: parsed.data,
          audit: (entry) => {
            audited = true;
            audit(db, { ...entry, userId: user.id, userName: user.name });
          },
        };
        const out = handler(ctx);
        if (out instanceof Promise) {
          throw new Error("defineAction handlers must be synchronous.");
        }
        if (!audited) {
          audit(db, { userId: user.id, userName: user.name, action: options.name ?? perm ?? "action", detail: parsed.data });
        }
        return { ok: true, data: out } as ActionResult<T>;
      });
      for (const path of options.revalidate ?? []) revalidatePath(path);
      await options.afterCommit?.({ user });
      return result;
    } catch (err) {
      if (err instanceof UserError) return { ok: false, error: err.message, fieldErrors: err.fieldErrors };
      console.error("[action] failed", err);
      return { ok: false, error: "Something went wrong. Please try again." };
    }
  }
  return execute as Action<S, T>;
}
