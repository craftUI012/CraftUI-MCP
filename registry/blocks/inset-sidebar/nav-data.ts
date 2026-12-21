import {
  Activity01Icon,
  Analytics01Icon,
  ChartBarLineIcon,
  ChartLineData01Icon,
  CreditCardIcon,
  DashboardSquare01Icon,
  File01Icon,
  FilterIcon,
  Folder01Icon,
  Invoice01Icon,
  Package01Icon,
  RepeatIcon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";

/* ─────────────────────────────────────────────────────────
 * NAV DATA: the sidebar's content, kept apart from its layout so it can be
 * replaced without touching any alignment. Server-safe (no JSX, no hooks).
 * ───────────────────────────────────────────────────────── */

/** One link in the sidebar. */
export interface NavItem {
  /** Unique id; matched against the active id. */
  id: string;
  /** Text in the row; also what the search matches. */
  label: string;
  /** A Hugeicons icon from `@hugeicons/core-free-icons`. */
  icon: IconSvgElement;
  /** Link target. Without it the row only changes the active item. */
  href?: string;
  /** Id of the level this row opens. A row with `to` opens that level in
   *  place of the list (with a back row) instead of navigating, and shows
   *  a chevron on the right spine. */
  to?: string;
}

/** A group of links, with an optional small heading. */
export interface NavGroup {
  /** Unique id. */
  id: string;
  /** Small heading above the links, e.g. "Data". Leave out for none. */
  label?: string;
  /** The links, in order. */
  items: NavItem[];
}

/** A deeper list: what a row with `to` opens in place of the main one. */
export interface Level {
  /** Unique id; rows point at it with `to`. */
  id: string;
  /** Name in the back row, e.g. "Analytics". */
  title: string;
  /** The level's groups, in order. */
  groups: NavGroup[];
}

/** A workspace in the header's switcher. */
export interface Workspace {
  /** Unique id. */
  id: string;
  /** Name shown in the header, e.g. "Northwind". */
  name: string;
  /** Background of the workspace's monogram, any CSS colour. */
  color: string;
}

/** The signed-in person, shown in the footer. */
export interface SidebarUser {
  /** Full name, e.g. "Maya Chen". */
  name: string;
  /** Photo URL; the initials show while it loads or when it's missing. */
  avatar?: string;
}

export const DEFAULT_WORKSPACES: Workspace[] = [
  { color: "oklch(0.55 0.17 265)", id: "northwind", name: "Northwind" },
  { color: "oklch(0.55 0.14 160)", id: "acme", name: "Acme Labs" },
];

export const DEFAULT_GROUPS: NavGroup[] = [
  {
    id: "main",
    items: [
      { icon: DashboardSquare01Icon, id: "dashboard", label: "Dashboard" },
      {
        icon: Analytics01Icon,
        id: "analytics",
        label: "Analytics",
        to: "analytics",
      },
      { icon: UserGroupIcon, id: "customers", label: "Customers" },
      { icon: CreditCardIcon, id: "billing", label: "Billing", to: "billing" },
    ],
  },
  {
    id: "data",
    items: [
      { icon: File01Icon, id: "reports", label: "Reports" },
      { icon: Folder01Icon, id: "exports", label: "Exports" },
    ],
    label: "Data",
  },
];

/** The levels the main list's rows open. */
export const DEFAULT_LEVELS: Level[] = [
  {
    groups: [
      {
        id: "main",
        items: [
          {
            icon: ChartLineData01Icon,
            id: "analytics-overview",
            label: "Overview",
          },
          {
            icon: Activity01Icon,
            id: "analytics-realtime",
            label: "Real-time",
          },
          { icon: FilterIcon, id: "analytics-funnels", label: "Funnels" },
          { icon: RepeatIcon, id: "analytics-retention", label: "Retention" },
        ],
      },
    ],
    id: "analytics",
    title: "Analytics",
  },
  {
    groups: [
      {
        id: "main",
        items: [
          { icon: Package01Icon, id: "billing-plans", label: "Plans" },
          { icon: Invoice01Icon, id: "billing-invoices", label: "Invoices" },
          {
            icon: CreditCardIcon,
            id: "billing-methods",
            label: "Payment methods",
          },
          { icon: ChartBarLineIcon, id: "billing-usage", label: "Usage" },
        ],
      },
    ],
    id: "billing",
    title: "Billing",
  },
];

export const DEFAULT_USER: SidebarUser = { name: "Maya Chen" };

/** Two letters for an avatar or monogram: "Maya Chen" → "MC". */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

/** The groups with only the links whose label contains `query` (any
 *  case); groups left empty drop out. An empty query keeps everything. */
export const filterGroups = (groups: NavGroup[], query: string) => {
  const q = query.trim().toLowerCase();
  if (!q) {
    return groups;
  }
  return groups
    .map((g) => ({
      ...g,
      items: g.items.filter((x) => x.label.toLowerCase().includes(q)),
    }))
    .filter((g) => g.items.length > 0);
};
