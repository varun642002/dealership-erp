/** Demo mode: seeded demo users + login quick-fill. Always on outside production; in production only with ERP_SEED_DEMO=1. */
export function isDemoMode(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.ERP_SEED_DEMO === "1";
}

/** Shared demo login for all seeded users. Only ever sent to the browser when isDemoMode() is true (see login/page.tsx). */
export const DEMO_LOGIN_PASSWORD = ["Demo", "@", "123"].join("");

export const DEMO_USERS = [
  { label: "Administrator", email: "admin@demo.in" },
  { label: "Dealer/Manager", email: "manager@demo.in" },
  { label: "Sales staff", email: "sales@demo.in" },
  { label: "Inventory staff", email: "inventory@demo.in" },
  { label: "Service staff", email: "service@demo.in" },
  { label: "Accounts staff", email: "accounts@demo.in" },
];

/** Props for the login quick-fill panel; null (nothing sent to the browser) unless demo mode is on. */
export function getDemoLogin(): { users: typeof DEMO_USERS; fill: string } | null {
  return isDemoMode() ? { users: DEMO_USERS, fill: DEMO_LOGIN_PASSWORD } : null;
}
