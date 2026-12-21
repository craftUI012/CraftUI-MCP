"use client";

import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useId, useRef } from "react";

import {
  useSidebar,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

import type { NavGroup } from "./nav-data";
import { FIELD, ICON, LABEL, ROW, SLOT } from "./sidebar-vars";

/* ─────────────────────────────────────────────────────────
 * NAV ROWS: the search field and the links. Every size comes from the
 * variables in sidebar-vars.ts (see DESIGN.md).
 *
 *   field  [pₓ][ 🔍 ][ g ][ Search ……………… ][ / ]   a field is a row: icon
 *                                                    on the spine, text on
 *                                                    the edge, shortcut on
 *                                                    the right spine
 *   row    [pₓ][ icon ][ g ][ label ……… ]
 *
 * Typing filters the links; "/" anywhere on the page jumps to the field,
 * Esc clears it.
 * ───────────────────────────────────────────────────────── */

/** A group's padding: P at the sides, none above or below. */
const GROUP = "px-(--sb-pad) py-0";

/** True when the person is typing somewhere, so "/" shouldn't be taken. */
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

export interface SearchFieldProps {
  /** The current query. */
  value: string;
  /** Called with the new query on every keystroke. */
  onChange: (value: string) => void;
}

export const SearchField = ({ value, onChange }: SearchFieldProps) => {
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const { state, isMobile } = useSidebar();
  // Hidden off-canvas on a wide screen: "/" has nothing to jump to.
  const hidden = state === "collapsed" && !isMobile;

  // "/" jumps to the field, unless the person is already typing.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key === "/" &&
        !hidden &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isTyping(event.target)
      ) {
        event.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hidden]);

  return (
    <SidebarGroup className={GROUP}>
      {/* A field is a row: the label wraps the whole row, so clicking
          anywhere in it focuses the input. */}
      <label className={FIELD}>
        <span className={SLOT} data-spine="left">
          <HugeiconsIcon
            className={cn(ICON, "text-muted-foreground")}
            icon={Search01Icon}
            strokeWidth={1.5}
          />
        </span>
        <input
          aria-describedby={hintId}
          aria-label="Search the sidebar"
          className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape" && value) {
              event.preventDefault();
              onChange("");
            }
          }}
          placeholder="Search"
          ref={input}
          type="search"
          value={value}
        />
        <span className={SLOT} data-spine="right">
          <kbd
            aria-hidden="true"
            className="rounded-[0.25rem] bg-foreground/[0.06] px-1 font-sans text-muted-foreground text-xs"
          >
            /
          </kbd>
        </span>
        <span className="sr-only" id={hintId}>
          Press slash to jump here, Escape to clear.
        </span>
      </label>
    </SidebarGroup>
  );
};

export interface NavRowsProps {
  /** The groups to show (already filtered). */
  groups: NavGroup[];
  /** Id of the current page. */
  active: string;
  /** Called with the id of the row that was picked. */
  onSelect: (id: string) => void;
  /** The search query, for the "no matches" line. */
  query: string;
  /** Called with the level id when a row with `to` is picked. */
  onDrill?: (levelId: string) => void;
}

/** The first row of a deeper level: the back arrow in the icon slot, the
 *  level's name on the text edge. Its name says where it goes. */
export const BackRow = ({
  title,
  parent,
  onBack,
}: {
  /** This level's name. */
  title: string;
  /** Where back goes, for its accessible name. */
  parent: string;
  onBack: () => void;
}) => (
  <SidebarGroup className={GROUP}>
    <SidebarMenu className="gap-0">
      <SidebarMenuItem>
        <SidebarMenuButton
          aria-label={`Back to ${parent}`}
          className={cn(ROW, "text-sidebar-foreground")}
          data-focus="back"
          onClick={onBack}
        >
          <span className={SLOT} data-spine="left">
            <HugeiconsIcon
              className={ICON}
              icon={ArrowLeft01Icon}
              strokeWidth={1.5}
            />
          </span>
          <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  </SidebarGroup>
);

export const NavRows = ({
  groups,
  active,
  onSelect,
  query,
  onDrill,
}: NavRowsProps) => {
  if (groups.length === 0) {
    // Nothing matched: one quiet line, starting on the text edge.
    return (
      <SidebarGroup className={GROUP}>
        <p
          className="flex h-(--sb-row) items-center truncate pl-[calc(var(--sb-inset)+var(--sb-icon)+var(--sb-gap))] text-muted-foreground text-sm"
          role="status"
        >
          No pages match “{query.trim()}”
        </p>
      </SidebarGroup>
    );
  }
  return groups.map((group) => (
    <SidebarGroup className={GROUP} key={group.id}>
      {group.label ? (
        <SidebarGroupLabel className={LABEL}>{group.label}</SidebarGroupLabel>
      ) : null}
      <SidebarMenu className="gap-0">
        {group.items.map((item) => {
          // A row that opens a level is a button, never the current page.
          const opens = Boolean(item.to);
          const isActive = !opens && item.id === active;
          return (
            <SidebarMenuItem key={item.id}>
              <SidebarMenuButton
                aria-current={isActive ? "page" : undefined}
                className={ROW}
                data-to={item.to}
                isActive={isActive}
                onClick={() =>
                  item.to ? onDrill?.(item.to) : onSelect(item.id)
                }
                render={
                  !opens && item.href ? <a href={item.href} /> : undefined
                }
              >
                <span className={SLOT} data-spine="left">
                  <HugeiconsIcon
                    className={ICON}
                    icon={item.icon}
                    strokeWidth={1.5}
                  />
                </span>
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {opens ? (
                  // Always shown: it means "go", not "open".
                  <span aria-hidden="true" className={SLOT} data-spine="right">
                    <HugeiconsIcon
                      className={ICON}
                      icon={ArrowRight01Icon}
                      strokeWidth={1.5}
                    />
                  </span>
                ) : null}
              </SidebarMenuButton>
            </SidebarMenuItem>
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  ));
};
