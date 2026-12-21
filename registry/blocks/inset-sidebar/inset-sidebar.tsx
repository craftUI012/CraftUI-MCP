"use client";

import { SidebarLeft01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type * as React from "react";
import { useEffect, useRef, useState } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

import type { Level, NavGroup, SidebarUser, Workspace } from "./nav-data";
import {
  DEFAULT_GROUPS,
  DEFAULT_LEVELS,
  DEFAULT_USER,
  DEFAULT_WORKSPACES,
  filterGroups,
  initials,
} from "./nav-data";
import { BackRow, NavRows, SearchField } from "./nav-rows";
import {
  BAND,
  CARD,
  ICON,
  LEVEL_MOTION,
  SIDEBAR_VARS,
  SLOT,
  SQUARE,
} from "./sidebar-vars";
import { WorkspaceSwitcher } from "./workspace-switcher";

/* ─────────────────────────────────────────────────────────
 * INSET SIDEBAR: the sidebar as a card floating on a tinted window, on
 * the shadcn Sidebar (variant="floating"). Read DESIGN.md before
 * changing any size.
 *
 *   window   tinted (sidebar token); the page sits on it too
 *   card     margin m = P on three sides, corners R = r + P (concentric
 *            with the rows), a layered shadow for its edge
 *     header   workspace switcher · hide button          (band H)
 *     content  search field, links, a "Data" group       (gap h/2);
 *              a row with a chevron opens a deeper level in place of
 *              the list: a 200ms cross-fade with an 8px nudge
 *     footer   the person                                (band H)
 *   page     top bar H + 2m tall, so its centre meets the card header's
 *
 *   md and up   the header's button or ⌘/Ctrl+B hides the card; the top
 *               bar's button brings it back
 *   below md    it opens as a sheet from the top bar
 * ───────────────────────────────────────────────────────── */

export interface InsetSidebarProps {
  /** Workspaces in the header's switcher; the first is current. */
  workspaces?: Workspace[];
  /** The groups of links; the search filters them. */
  groups?: NavGroup[];
  /** Deeper levels, opened by rows with `to` (Analytics, Billing). */
  levels?: Level[];
  /** The signed-in person, shown in the footer. */
  user?: SidebarUser;
  /** Id of the link that starts active. Defaults to the first. */
  defaultActive?: string;
  /** Called with the id of each link picked (not when a row opens a level). */
  onNavigate?: (id: string) => void;
  /** Called with a level's id when it opens, and `null` back on the main list. */
  onLevelChange?: (levelId: string | null) => void;
  /** Called when a workspace is picked in the switcher. */
  onSwitchWorkspace?: (id: string) => void;
  /** Called from the switcher's "Create workspace"; leave it out and the menu has no such item. */
  onCreateWorkspace?: () => void;
  /** The page beside the sidebar. Defaults to placeholder content. */
  children?: React.ReactNode;
  /** Height and placement, e.g. "h-svh" (the default) or "h-[40rem]". */
  className?: string;
  /**
   * Sizes for this one sidebar, overriding the numbers in sidebar-vars.ts,
   * e.g. `{ "--sb-icon": "1.25rem", "--sb-card": "16rem" }`. The margin,
   * the card's corners and the top bar follow from them.
   */
  style?: React.CSSProperties;
}

/** The header's hide button, on the right spine. */
const HideButton = () => {
  const { isMobile, toggleSidebar } = useSidebar();
  const label = isMobile ? "Close sidebar" : "Hide sidebar";
  return (
    <button
      aria-label={label}
      className={SQUARE}
      data-spine="right"
      onClick={toggleSidebar}
      title={label}
      type="button"
    >
      <span className={SLOT}>
        <HugeiconsIcon
          className={ICON}
          icon={SidebarLeft01Icon}
          strokeWidth={1.5}
        />
      </span>
    </button>
  );
};

/** The page's top bar: H + 2m tall, so its centre (m + H/2) is the card
 *  header's. Its sidebar button shows only when the card is hidden, or on
 *  phones: otherwise the card's own button does the job. */
const TopBar = ({ title }: { title: string }) => {
  const { state, isMobile } = useSidebar();
  const showTrigger = isMobile || state === "collapsed";
  return (
    <header className="sticky top-0 z-10 flex h-(--sb-top) shrink-0 items-center gap-(--sb-gap) px-(--sb-pad)">
      {showTrigger ? (
        <SidebarTrigger className="size-(--sb-row) rounded-(--sb-radius) text-muted-foreground" />
      ) : null}
      <h1
        className={cn(
          "min-w-0 truncate font-medium text-foreground text-sm",
          showTrigger ? "" : "pl-(--sb-inset)"
        )}
      >
        {title}
      </h1>
    </header>
  );
};

/** Stand-in page content, replaced by `children`. */
const PlaceholderPage = () => (
  <div aria-hidden="true" className="flex flex-col gap-3 p-6">
    {[78, 62, 70, 44, 66].map((w) => (
      <div
        className="h-2.5 rounded-full bg-foreground/[0.06]"
        key={w}
        style={{ width: `${w}%` }}
      />
    ))}
  </div>
);

export const InsetSidebar = ({
  workspaces = DEFAULT_WORKSPACES,
  groups = DEFAULT_GROUPS,
  levels = DEFAULT_LEVELS,
  user = DEFAULT_USER,
  defaultActive,
  onNavigate,
  onLevelChange,
  onSwitchWorkspace,
  onCreateWorkspace,
  children,
  className,
  style,
}: InsetSidebarProps) => {
  const [active, setActive] = useState(
    defaultActive ?? groups[0]?.items[0]?.id ?? ""
  );
  const [query, setQuery] = useState("");
  // The open level (null: the main list), and which way the last move went.
  const [levelId, setLevelId] = useState<string | null>(null);
  const [direction, setDirection] = useState(1);
  const reduce = useReducedMotion();
  const panes = useRef<HTMLDivElement>(null);
  // What to focus once the new list is in: its back row, or the row that
  // opened the level we just left.
  const focusNext = useRef<string | null>(null);
  const level = levels.find((l) => l.id === levelId);
  const shown = level ? level.groups : groups;
  // Your sizes go after the defaults, on the same element, so the derived
  // values (declared alongside) are worked out from them.
  const vars = { ...SIDEBAR_VARS, ...style } as React.CSSProperties;
  const select = (id: string) => {
    setActive(id);
    onNavigate?.(id);
  };
  const open = (id: string) => {
    if (!levels.some((l) => l.id === id)) {
      return;
    }
    setDirection(1);
    focusNext.current = '[data-focus="back"]';
    setQuery("");
    setLevelId(id);
    onLevelChange?.(id);
  };
  const back = () => {
    setDirection(-1);
    focusNext.current = `[data-to="${levelId}"]`;
    setQuery("");
    setLevelId(null);
    onLevelChange?.(null);
  };

  // Move focus into the list that just came in (the old one is leaving).
  useEffect(() => {
    const target = focusNext.current;
    if (!target) {
      return;
    }
    focusNext.current = null;
    const frame = requestAnimationFrame(() => {
      panes.current
        ?.querySelector<HTMLElement>(
          `[data-level="${levelId ?? "main"}"] ${target}`
        )
        ?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [levelId]);

  const title =
    [...groups, ...levels.flatMap((l) => l.groups)]
      .flatMap((g) => g.items)
      .find((x) => x.id === active)?.label ?? "";
  /** Each list drifts P in the direction of travel as it fades. */
  const drift = (d: number) =>
    reduce ? { opacity: 0 } : { opacity: 0, x: d * LEVEL_MOTION.nudge };

  return (
    <SidebarProvider
      className={cn(
        // The window: tinted, under both the card and the page.
        "relative h-svh min-h-0 overflow-hidden bg-sidebar",
        // The gap beside the sidebar pushes the page: it must move on the
        // same curve and duration as the sidebar, or a seam opens mid-move.
        "[&_[data-slot=sidebar-gap]]:duration-200 [&_[data-slot=sidebar-gap]]:ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:[&_[data-slot=sidebar-gap]]:transition-none",
        className
      )}
      style={vars}
    >
      {/* Inside the block, not pinned to the window. Hide / show answers
          at once: a strong ease-out drawer curve. */}
      <Sidebar
        className={cn(
          "absolute h-full duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
          CARD
        )}
        variant="floating"
      >
        {/* The variables again: on phones the sidebar opens in a sheet,
            in a portal outside the provider, where they wouldn't reach. */}
        <div className="contents" style={vars}>
          <SidebarHeader className={BAND}>
            <WorkspaceSwitcher
              onCreate={onCreateWorkspace}
              onSwitch={onSwitchWorkspace}
              workspaces={workspaces}
            />
            <HideButton />
          </SidebarHeader>

          {/* Header's bottom padding P + this top padding = h/2, the same
              space as between groups. */}
          <SidebarContent className="gap-(--sb-section) pt-[max(0rem,calc(var(--sb-section)-var(--sb-pad)))] pb-(--sb-pad)">
            <SearchField onChange={setQuery} value={query} />
            {/* Screen readers hear which list opened. */}
            <p aria-live="polite" className="sr-only">
              {level ? level.title : ""}
            </p>
            {/* The lists cross-fade in one grid cell: both are there for
                the 200ms, the new one over the old. */}
            <div className="grid" ref={panes}>
              <AnimatePresence custom={direction} initial={false}>
                <motion.div
                  animate={{ opacity: 1, x: 0 }}
                  className="col-start-1 row-start-1 flex min-w-0 flex-col gap-(--sb-section)"
                  custom={direction}
                  data-level={levelId ?? "main"}
                  exit="leave"
                  initial="enter"
                  key={levelId ?? "main"}
                  transition={
                    reduce
                      ? { duration: 0.12 }
                      : {
                          duration: LEVEL_MOTION.duration,
                          ease: LEVEL_MOTION.ease,
                        }
                  }
                  variants={{
                    // The new list comes from the side you're heading to;
                    // the old one drifts to the other.
                    enter: (d: number) => drift(d),
                    leave: (d: number) => drift(-d),
                  }}
                >
                  {level ? (
                    <BackRow
                      onBack={back}
                      parent="the main list"
                      title={level.title}
                    />
                  ) : null}
                  <NavRows
                    active={active}
                    groups={filterGroups(shown, query)}
                    onDrill={open}
                    onSelect={select}
                    query={query}
                  />
                </motion.div>
              </AnimatePresence>
            </div>
          </SidebarContent>

          <SidebarFooter className={BAND}>
            <div className="flex h-(--sb-row) min-w-0 flex-1 items-center gap-(--sb-gap) px-(--sb-inset)">
              {/* 1.5i avatar in an i slot: it overflows evenly, so its
                  centre stays on the spine. */}
              <span className={SLOT} data-spine="left">
                <Avatar className="size-[calc(var(--sb-icon)*1.5)]">
                  {user.avatar ? (
                    <AvatarImage alt="" src={user.avatar} />
                  ) : null}
                  <AvatarFallback className="text-[length:calc(var(--sb-icon)*0.625)]">
                    {initials(user.name)}
                  </AvatarFallback>
                </Avatar>
              </span>
              <span className="min-w-0 truncate font-medium text-sidebar-foreground text-sm">
                {user.name}
              </span>
            </div>
          </SidebarFooter>
        </div>
        <SidebarRail />
      </Sidebar>

      {/* The page sits on the window's tint, beside the card. */}
      <SidebarInset className="min-h-0 overflow-y-auto bg-transparent">
        <TopBar title={title} />
        {children ?? <PlaceholderPage />}
      </SidebarInset>
    </SidebarProvider>
  );
};

export default InsetSidebar;
