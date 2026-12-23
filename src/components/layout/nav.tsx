import {
  AlertTriangle, ArrowLeftRight, Banknote, CalendarClock, SlidersHorizontal, Tags, Undo2,
  BarChart3, BookOpen, Boxes, ClipboardCheck, ClipboardList, FileInput, FileText, HandCoins, IndianRupee,
  Landmark, LayoutDashboard, LineChart, MessageSquare, PackagePlus, PackageSearch, Receipt,
  ScrollText, Settings, ShieldCheck, ShoppingCart, Tractor, TrendingUp, Truck, UserCog, Users, Wallet, Wrench,
  type LucideIcon,
} from "lucide-react";
import { can, type NavItem, type Perm, type Role } from "@/lib/permissions";

export const ICONS: Record<string, LucideIcon> = {
  AlertTriangle, ArrowLeftRight, Banknote, CalendarClock, SlidersHorizontal, Tags, Undo2,
  BarChart3, BookOpen, Boxes, ClipboardCheck, ClipboardList, FileInput, FileText, HandCoins, IndianRupee,
  Landmark, LayoutDashboard, LineChart, MessageSquare, PackagePlus, PackageSearch, Receipt,
  ScrollText, Settings, ShieldCheck, ShoppingCart, Tractor, TrendingUp, Truck, UserCog, Users, Wallet, Wrench,
};

export function NavIcon({ name, size = 18, className }: { name: string; size?: number; className?: string }) {
  const Icon = ICONS[name] ?? FileText;
  return <Icon size={size} strokeWidth={1.75} className={className} aria-hidden />;
}

const ACRONYMS = new Set(["CRM", "ERP", "GST"]);

/** "3 Machinery & Products" -> "Machinery & products" (drops the ordinal, sentence case, keeps acronyms). */
export function groupLabel(group: string): string {
  return group
    .replace(/^\d+\s+/, "")
    .split(" ")
    .map((w, i) => (i === 0 || ACRONYMS.has(w) || w === "&" ? w : w.toLowerCase()))
    .join(" ");
}

export type NavGroup = { name: string; label: string; items: NavItem[] };

export function groupNav(nav: NavItem[]): NavGroup[] {
  const groups: NavGroup[] = [];
  for (const item of nav) {
    const g = groups.find((x) => x.name === item.group);
    if (g) g.items.push(item);
    else groups.push({ name: item.group, label: groupLabel(item.group), items: [item] });
  }
  return groups;
}

export function activeHrefFor(pathname: string, nav: NavItem[]): string | undefined {
  return nav
    .filter((n) => pathname === n.href || pathname.startsWith(n.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

export type CreateLink = { label: string; href: string; perm: Perm; icon: string; hint: string };

/** Quick-create targets (all are existing /new routes). */
export const CREATE_LINKS: CreateLink[] = [
  { label: "Customer", href: "/customers/new", perm: "customers.edit", icon: "Users", hint: "Add a farmer or business" },
  { label: "Enquiry", href: "/enquiries/new", perm: "enquiries.manage", icon: "MessageSquare", hint: "Log a new lead" },
  { label: "Quotation", href: "/sales/quotations/new", perm: "sales.create", icon: "FileText", hint: "Price a machine or parts" },
  { label: "Invoice", href: "/sales/invoices/new", perm: "sales.create", icon: "Receipt", hint: "Bill a sale" },
  { label: "Product", href: "/products/new", perm: "catalog.edit", icon: "Tractor", hint: "Add machinery or a spare part" },
  { label: "Purchase order", href: "/procurement/orders/new", perm: "purchases.manage", icon: "ShoppingCart", hint: "Order stock from a supplier" },
  { label: "Job card", href: "/service/jobs/new", perm: "service.manage", icon: "Wrench", hint: "Open a service job" },
];

export function createLinksFor(role: Role): CreateLink[] {
  return CREATE_LINKS.filter((c) => can(role, c.perm));
}

export type Crumb = { label: string; href?: string };

const SEGMENT_LABELS: Record<string, string> = { new: "New", edit: "Edit", print: "Print", password: "Change password", account: "Account" };

function titleize(seg: string): string {
  if (SEGMENT_LABELS[seg]) return SEGMENT_LABELS[seg];
  if (/^\d+$/.test(seg)) return `#${seg}`;
  const t = seg.replace(/[-_]+/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** module > page > sub-page, derived from the pathname and the nav the user can see. */
export function crumbsFor(pathname: string, nav: NavItem[]): Crumb[] {
  const href = activeHrefFor(pathname, nav);
  const item = nav.find((n) => n.href === href);
  if (!item) {
    const segs = pathname.split("/").filter(Boolean);
    return segs.map((s, i) => ({ label: titleize(s), href: i < segs.length - 1 && s !== "account" ? "/" + segs.slice(0, i + 1).join("/") : undefined }));
  }
  const rest = pathname.slice(item.href.length).split("/").filter(Boolean);
  const crumbs: Crumb[] = [];
  if (item.group !== "Overview") crumbs.push({ label: groupLabel(item.group) });
  crumbs.push({ label: item.label, href: rest.length ? item.href : undefined });
  rest.forEach((s, i) => crumbs.push({ label: titleize(s), href: i < rest.length - 1 ? `${item.href}/${rest.slice(0, i + 1).join("/")}` : undefined }));
  return crumbs;
}
