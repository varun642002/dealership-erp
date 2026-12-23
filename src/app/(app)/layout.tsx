import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell, SIDEBAR_COOKIE } from "@/components/layout/AppShell";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { navFor } from "@/lib/permissions";
import { getSetting } from "@/lib/settings";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSession();
  if (!user) redirect("/login");
  // A pending forced change shows only the account page; real enforcement is requireUser() in every page/action.
  const nav = user.mustChangePw ? [] : navFor(user.role);
  const dealerName = getSetting(getDb(), "dealer_name", "Dealership ERP");
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "collapsed";
  return (
    <AppShell user={{ name: user.name, role: user.role }} nav={nav} dealerName={dealerName} defaultCollapsed={collapsed}>
      {children}
    </AppShell>
  );
}
