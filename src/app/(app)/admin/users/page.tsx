import { PageHeader } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { all, getDb } from "@/lib/db";
import { ROLES } from "@/lib/permissions";
import { UsersManager, type UserRowData } from "./UsersManager";

export const metadata = { title: "Users" };

export default async function UsersPage() {
  const me = await requirePerm("users.manage");
  const users = all<UserRowData>(
    getDb(),
    "SELECT id, name, email, role, active, must_change_pw, last_login_at, locked_until FROM users ORDER BY active DESC, name",
  );
  return (
    <>
      <PageHeader title="Users & roles" description="Create staff accounts, assign roles, reset passwords and deactivate access." />
      <UsersManager users={users} meId={me.id} roles={[...ROLES]} />
    </>
  );
}
