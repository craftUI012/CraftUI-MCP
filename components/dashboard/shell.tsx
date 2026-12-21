"use client";

import {
  Alert02Icon,
  CodeIcon,
  DashboardSquare01Icon,
  LockKeyIcon,
  Package01Icon,
  PaintBrush01Icon,
  Search01Icon,
  Target02Icon,
} from "@hugeicons/core-free-icons";
import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type * as React from "react";

import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CRAFTUI_ORIGIN } from "@/constants/site";
import { cn } from "@/lib/utils";
import type { NavGroup, Workspace } from "@/registry/blocks/inset-sidebar/nav-data";
import { InsetSidebar } from "@/registry/blocks/inset-sidebar/inset-sidebar";
import type { Scope } from "@/src/server/dashboard-data";

import { RANGE_OPTIONS, scopeFrom, SERVER_OPTIONS } from "./api";
import { SERIES_VARS } from "./line-chart";
import { INSET } from "./ui";

/* ─────────────────────────────────────────────────────────
 * DASHBOARD SHELL: craftUI's Inset sidebar (registry/blocks/inset-sidebar,
 * copied byte for byte by brand:sync, never edited here: everything below
 * is props). Its page area holds the scope row, then the page.
 *
 *   sidebar   Overview · Demand (Searches, Goals, Paid interest) ·
 *             Quality (Items, Tweaks, Problems, Setups)
 *   switcher  the two admin areas: this dashboard, craftUI's admin panel
 *   footer    the signed-in admin
 *   scope     range (7 / 30 / 90 days) and address, in the URL, so every
 *             page shows the same slice and a link keeps it
 *
 * MOTION (read many times a day, so almost none):
 *   pages and scope changes   no transition; while the next data loads
 *                             the page holds its last render at 60%
 *                             opacity (150ms ease-out), so nothing jumps
 *   segmented controls        colour only, 150ms
 *   the sidebar               the block's own (hide/show 200ms drawer curve)
 *   reduced motion            no transitions at all
 * ───────────────────────────────────────────────────────── */

export const PAGES = [
  { href: "/dashboard", id: "overview", label: "Overview" },
  { href: "/dashboard/searches", id: "searches", label: "Searches" },
  { href: "/dashboard/goals", id: "goals", label: "Goals" },
  { href: "/dashboard/paid", id: "paid", label: "Paid interest" },
  { href: "/dashboard/items", id: "items", label: "Items" },
  { href: "/dashboard/tweaks", id: "tweaks", label: "Tweaks" },
  { href: "/dashboard/problems", id: "problems", label: "Problems" },
  { href: "/dashboard/setups", id: "setups", label: "Setups" },
] as const;

const ICONS = {
  goals: Target02Icon,
  items: Package01Icon,
  overview: DashboardSquare01Icon,
  paid: LockKeyIcon,
  problems: Alert02Icon,
  searches: Search01Icon,
  setups: CodeIcon,
  tweaks: PaintBrush01Icon,
};

const GROUPS: { id: string; label?: string; pages: (typeof PAGES)[number]["id"][] }[] = [
  { id: "main", pages: ["overview"] },
  { id: "demand", label: "Demand", pages: ["searches", "goals", "paid"] },
  { id: "quality", label: "Quality", pages: ["items", "tweaks", "problems", "setups"] },
];

const WORKSPACES: Workspace[] = [
  { color: "var(--primary)", id: "mcp", name: "craftUI MCP" },
  { color: "oklch(0.32 0 0)", id: "craftui", name: "craftUI admin" },
];

const searchOf = (scope: Scope) => `?days=${scope.days}&server=${scope.server}`;

const groupsFor = (scope: Scope): NavGroup[] =>
  GROUPS.map((group) => ({
    id: group.id,
    items: group.pages.map((id) => {
      const page = PAGES.find((p) => p.id === id)!;
      return {
        href: `${page.href}${searchOf(scope)}`,
        icon: ICONS[id],
        id,
        label: page.label,
      };
    }),
    label: group.label,
  }));

export const pageIdOf = (pathname: string) =>
  PAGES.find((page) => page.href === pathname.replace(/\/$/, ""))?.id ?? "overview";

/** The scope row: range, address, sign out. One row above everything it
 *  scopes. */
const ScopeRow = () => {
  const navigate = useNavigate();
  // The location being loaded, not the one on screen: a click shows at
  // once, while the page under it waits for its data.
  const search = useRouterState({
    select: (state) => state.location.searchStr,
  });
  const scope = scopeFrom(Object.fromEntries(new URLSearchParams(search)));
  const set = (next: Partial<Scope>) =>
    navigate({
      search: { ...scope, ...next } as never,
      to: ".",
    });
  const segmented =
    "bg-foreground/[0.05] h-9 rounded-(--sb-radius) p-0.5 [&_[data-slot=tabs-trigger]]:h-full [&_[data-slot=tabs-trigger]]:px-3 [&_[data-slot=tabs-trigger]]:text-base [&_[data-slot=tabs-trigger]]:font-normal [&_[data-slot=tabs-trigger]]:text-muted-foreground [&_[data-slot=tabs-trigger]]:transition-colors [&_[data-slot=tabs-trigger]]:duration-150 [&_[data-slot=tabs-trigger][data-active]]:text-foreground motion-reduce:[&_[data-slot=tabs-trigger]]:transition-none";
  return (
    <div className={cn("flex flex-wrap items-center gap-3 pb-8", INSET)}>
      <Tabs value={String(scope.days)} onValueChange={(value) => set({ days: Number(value) as Scope["days"] })}>
        <TabsList aria-label="Range" className={segmented}>
          {RANGE_OPTIONS.map((days) => (
            <TabsTrigger key={days} value={String(days)}>
              {days} days
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Tabs value={scope.server} onValueChange={(value) => set({ server: value as Scope["server"] })}>
        <TabsList aria-label="Address" className={segmented}>
          {SERVER_OPTIONS.map((option) => (
            <TabsTrigger key={option.value} value={option.value}>
              {option.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <form method="post" action="/dashboard/signout" className="ml-auto">
        <Button type="submit" variant="ghost" className="-mr-3 text-base font-normal text-muted-foreground">
          Sign out
        </Button>
      </form>
    </div>
  );
};

export const DashboardShell = ({
  name,
  scope,
  children,
}: {
  name: string;
  scope: Scope;
  children: React.ReactNode;
}) => {
  const router = useRouter();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const pending = useRouterState({ select: (state) => state.status === "pending" });
  const pageId = pageIdOf(pathname);

  // The block keeps the active row itself and only reads defaultActive when
  // it mounts. A click keeps it in step; Back and Forward don't, so then the
  // block is mounted again on the page the browser went to.
  const [selected, setSelected] = useState<string>(pageId);
  const [mount, setMount] = useState(0);
  useEffect(() => {
    if (pageId !== selected) {
      setSelected(pageId);
      setMount((n) => n + 1);
    }
    // Only a change of page decides this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId]);

  // The sidebar's links are plain <a>s (they work without JavaScript and
  // open in a new tab); a plain click goes through the router instead of
  // reloading the page.
  const onClickCapture = (event: React.MouseEvent) => {
    const link = (event.target as HTMLElement).closest("a");
    const href = link?.getAttribute("href");
    if (
      !href?.startsWith("/dashboard") ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    router.navigate({ href });
  };

  return (
    <div onClickCapture={onClickCapture} className={SERIES_VARS}>
      <InsetSidebar
        key={mount}
        workspaces={WORKSPACES}
        groups={groupsFor(scope)}
        levels={[]}
        user={{ name }}
        defaultActive={pageId}
        onNavigate={setSelected}
        onSwitchWorkspace={(id) => {
          if (id === "craftui") {
            window.location.assign(`${CRAFTUI_ORIGIN}/admin-panel-craft`);
          }
        }}
      >
        <div
          className={cn(
            "transition-opacity duration-150 ease-out motion-reduce:transition-none",
            pending && "opacity-60"
          )}
        >
          <div className="px-(--sb-pad)">
            <ScopeRow />
          </div>
          {children}
        </div>
      </InsetSidebar>
    </div>
  );
};
