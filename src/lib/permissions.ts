/** Role/permission matrix and navigation. Pure (no server-only imports) so client components can use it. */

export const ROLES = ["admin", "manager", "sales", "inventory", "service", "accounts"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrator",
  manager: "Dealer/Manager",
  sales: "Sales staff",
  inventory: "Inventory staff",
  service: "Service staff",
  accounts: "Accounts staff",
};

const ALL: Role[] = [...ROLES];

export const PERMISSIONS = {
  "users.manage": ["admin"],
  "settings.edit": ["admin"],
  "audit.view": ["admin", "manager"],
  "catalog.view": ALL,
  "catalog.edit": ["admin", "manager", "inventory"],
  "stock.adjust": ["admin", "manager", "inventory"],
  "purchases.manage": ["admin", "manager", "inventory"],
  "suppliers.manage": ["admin", "manager", "inventory"],
  "customers.view": ALL,
  "customers.edit": ["admin", "manager", "sales", "service"],
  "enquiries.manage": ["admin", "manager", "sales"],
  "sales.view": ["admin", "manager", "sales", "accounts", "inventory"],
  "sales.create": ["admin", "manager", "sales"],
  "payments.record": ["admin", "manager", "accounts"],
  "expenses.manage": ["admin", "manager", "accounts"],
  "service.manage": ["admin", "manager", "service"],
  "service.view": ["admin", "manager", "sales", "service", "inventory"],
  "reports.sales": ["admin", "manager", "sales", "accounts"],
  "reports.stock": ["admin", "manager", "inventory"],
  "reports.service": ["admin", "manager", "service"],
  "reports.financial": ["admin", "manager", "accounts"],
  "forecast.view": ["admin", "manager", "inventory", "sales", "accounts"],
  "forecast.run": ["admin", "manager", "inventory"],
  "reorder.view": ["admin", "manager", "inventory"],
  "reorder.createpo": ["admin", "manager", "inventory"],
} as const satisfies Record<string, readonly Role[]>;

export type Perm = keyof typeof PERMISSIONS;

export function can(role: Role | null | undefined, perm: Perm): boolean {
  if (!role) return false;
  return (PERMISSIONS[perm] as readonly Role[]).includes(role);
}

export type NavItem = {
  label: string;
  href: string;
  /** null = any signed-in user */
  perm: Perm | null;
  group: string;
  /** lucide icon name, resolved in the Sidebar component */
  icon: string;
};

export const NAV: NavItem[] = [
  { group: "Overview", label: "Dashboard", href: "/dashboard", perm: null, icon: "LayoutDashboard" },

  { group: "1 User & Role Management", label: "Users", href: "/admin/users", perm: "users.manage", icon: "UserCog" },
  { group: "1 User & Role Management", label: "Audit log", href: "/admin/audit", perm: "audit.view", icon: "ScrollText" },
  { group: "1 User & Role Management", label: "Settings", href: "/admin/settings", perm: "settings.edit", icon: "Settings" },

  { group: "2 Customer & CRM", label: "Customers", href: "/customers", perm: "customers.view", icon: "Users" },
  { group: "2 Customer & CRM", label: "Enquiries", href: "/enquiries", perm: "enquiries.manage", icon: "MessageSquare" },
  { group: "2 Customer & CRM", label: "Follow-ups", href: "/followups", perm: "enquiries.manage", icon: "CalendarClock" },

  { group: "3 Machinery & Products", label: "Products", href: "/products", perm: "catalog.view", icon: "Tractor" },
  { group: "3 Machinery & Products", label: "Categories", href: "/products/categories", perm: "catalog.view", icon: "Tags" },

  { group: "4 Sales & Invoicing", label: "Quotations", href: "/sales/quotations", perm: "sales.view", icon: "FileText" },
  { group: "4 Sales & Invoicing", label: "Sales orders", href: "/sales/orders", perm: "sales.view", icon: "ClipboardCheck" },
  { group: "4 Sales & Invoicing", label: "Invoices", href: "/sales/invoices", perm: "sales.view", icon: "Receipt" },
  { group: "4 Sales & Invoicing", label: "Payments", href: "/sales/payments", perm: "payments.record", icon: "IndianRupee" },

  { group: "5 Inventory & Spares", label: "Stock", href: "/inventory/stock", perm: "catalog.view", icon: "Boxes" },
  { group: "5 Inventory & Spares", label: "Low stock", href: "/inventory/low-stock", perm: "catalog.view", icon: "AlertTriangle" },
  { group: "5 Inventory & Spares", label: "Adjustments", href: "/inventory/adjustments", perm: "stock.adjust", icon: "SlidersHorizontal" },
  { group: "5 Inventory & Spares", label: "Transfers", href: "/inventory/transfers", perm: "catalog.view", icon: "ArrowLeftRight" },
  { group: "5 Inventory & Spares", label: "Sales returns", href: "/inventory/returns", perm: "sales.view", icon: "Undo2" },

  { group: "6 Procurement & Suppliers", label: "Suppliers", href: "/procurement/suppliers", perm: "suppliers.manage", icon: "Truck" },
  { group: "6 Procurement & Suppliers", label: "Purchase orders", href: "/procurement/orders", perm: "purchases.manage", icon: "ShoppingCart" },
  { group: "6 Procurement & Suppliers", label: "Purchase invoices", href: "/procurement/invoices", perm: "purchases.manage", icon: "FileInput" },

  { group: "7 Service & Job Cards", label: "Job cards", href: "/service/jobs", perm: "service.view", icon: "Wrench" },
  { group: "7 Service & Job Cards", label: "Warranties", href: "/service/warranties", perm: "service.view", icon: "ShieldCheck" },
  { group: "7 Service & Job Cards", label: "Service due", href: "/service/due", perm: "service.view", icon: "CalendarClock" },

  { group: "8 Demand Forecasting", label: "Forecasting", href: "/forecasting", perm: "forecast.view", icon: "TrendingUp" },

  { group: "9 Reorder & Decisions", label: "Reorder planning", href: "/reorder", perm: "reorder.view", icon: "PackagePlus" },

  { group: "Accounts", label: "Cash book", href: "/accounts/cash-book", perm: "expenses.manage", icon: "BookOpen" },
  { group: "Accounts", label: "Expenses", href: "/accounts/expenses", perm: "expenses.manage", icon: "Wallet" },
  { group: "Accounts", label: "Receivables", href: "/accounts/receivables", perm: "payments.record", icon: "HandCoins" },
  { group: "Accounts", label: "Payables", href: "/accounts/payables", perm: "expenses.manage", icon: "Banknote" },

  { group: "10 Dashboard & Reports", label: "Sales report", href: "/reports/sales", perm: "reports.sales", icon: "BarChart3" },
  { group: "10 Dashboard & Reports", label: "Inventory report", href: "/reports/inventory", perm: "reports.stock", icon: "PackageSearch" },
  { group: "10 Dashboard & Reports", label: "Service report", href: "/reports/service", perm: "reports.service", icon: "ClipboardList" },
  { group: "10 Dashboard & Reports", label: "Forecast report", href: "/reports/forecast", perm: "forecast.view", icon: "LineChart" },
  { group: "10 Dashboard & Reports", label: "Financial report", href: "/reports/financial", perm: "reports.financial", icon: "Landmark" },
];

export function navFor(role: Role): NavItem[] {
  return NAV.filter((n) => n.perm === null || can(role, n.perm));
}
