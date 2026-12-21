"use client";

import { PlusSignIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import type { Workspace } from "./nav-data";
import { initials } from "./nav-data";
import { ROW, SLOT } from "./sidebar-vars";

/* ─────────────────────────────────────────────────────────
 * WORKSPACE SWITCHER: the header's first row. The monogram is sized like
 * an icon (i × i), so it sits in the icon column; the name starts on the
 * text edge. The button stops where the header's square buttons start.
 *
 * The menu opens in a portal, outside the sidebar, so the sidebar's
 * variables don't reach it: its sizes are fixed classes on purpose.
 * ───────────────────────────────────────────────────────── */

/** A workspace's monogram. In the sidebar it is i × i (glyph 0.625i,
 *  corner i/4); pass a className with fixed sizes to use it elsewhere. */
const Monogram = ({
  workspace,
  className,
}: {
  workspace: Workspace;
  className?: string;
}) => (
  <span
    aria-hidden="true"
    className={cn(
      "flex size-(--sb-icon) shrink-0 items-center justify-center rounded-[calc(var(--sb-icon)/4)] font-medium text-[length:calc(var(--sb-icon)*0.625)] text-white leading-none",
      className
    )}
    style={{ background: workspace.color }}
  >
    {initials(workspace.name).slice(0, 1)}
  </span>
);

export interface WorkspaceSwitcherProps {
  /** Every workspace the person can switch to; the first is current. */
  workspaces: Workspace[];
  /** Called with the id of the workspace picked. */
  onSwitch?: (id: string) => void;
  /** Called from "Create workspace"; leave it out and the menu has no such item. */
  onCreate?: () => void;
}

export const WorkspaceSwitcher = ({
  workspaces,
  onSwitch,
  onCreate,
}: WorkspaceSwitcherProps) => {
  const [currentId, setCurrentId] = useState(workspaces[0]?.id);
  const current = workspaces.find((w) => w.id === currentId) ?? workspaces[0];
  if (!current) {
    return null;
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          ROW,
          "flex min-w-0 flex-1 items-center text-left text-sidebar-foreground outline-hidden ring-sidebar-ring transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-inset data-[popup-open]:bg-sidebar-accent"
        )}
      >
        <span className={SLOT} data-spine="left">
          <Monogram workspace={current} />
        </span>
        <span className="min-w-0 truncate font-medium text-sm">
          {current.name}
        </span>
        <span className="sr-only">, switch workspace</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="font-normal text-muted-foreground text-xs">
            Workspaces
          </DropdownMenuLabel>
          {workspaces.map((w) => (
            <DropdownMenuItem
              className="gap-2"
              key={w.id}
              onClick={() => {
                setCurrentId(w.id);
                onSwitch?.(w.id);
              }}
            >
              <Monogram
                className="size-5 rounded-[0.3125rem] text-[length:0.625rem]"
                workspace={w}
              />
              <span className="min-w-0 flex-1 truncate">{w.name}</span>
              {w.id === current.id ? (
                <HugeiconsIcon
                  className="size-4 text-muted-foreground"
                  icon={Tick02Icon}
                  strokeWidth={1.5}
                />
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        {/* Only with a handler: an item that does nothing is a dead end. */}
        {onCreate ? (
          <DropdownMenuItem className="mt-1 gap-2" onClick={onCreate}>
            <span className="flex size-5 items-center justify-center">
              <HugeiconsIcon
                className="size-4 text-muted-foreground"
                icon={PlusSignIcon}
                strokeWidth={1.5}
              />
            </span>
            Create workspace
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
