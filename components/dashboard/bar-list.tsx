"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import { count, percent } from "./format";
import { INSET } from "./ui";

/* ─────────────────────────────────────────────────────────
 * BAR LIST: one whole split into ranked parts (Setups: which framework,
 * which Tailwind, which shadcn base). Ranked horizontal bars, largest
 * first, one hue (series slot 1): the parts are compared with each
 * other, so they share one baseline.
 *
 *   row    name on the text line, its share at the right; the bar under
 *          them across the whole column (beside the name, three lists in
 *          a row left each bar about 100px)
 *   bar    its share of the whole, on a faint track that is the whole;
 *          0.5rem thick, 4px rounded end, square at the baseline
 *   hover  the row (and keyboard focus) shows the count and the share
 * ───────────────────────────────────────────────────────── */

export interface BarRow {
  label: string;
  value: number;
}

export const BarList = ({
  rows,
  unit,
  empty,
}: {
  rows: BarRow[];
  /** What a value counts, e.g. "callers a day". */
  unit: string;
  empty: string;
}) => {
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  if (rows.length === 0) {
    return <p className={cn("text-muted-foreground", INSET)}>{empty}</p>;
  }
  return (
    <ul className="flex flex-col">
      {rows.map((row) => (
        <li key={row.label}>
          <Tooltip>
            <TooltipTrigger
              render={
                <div
                  tabIndex={0}
                  aria-label={`${row.label}: ${count(row.value)} ${unit}, ${percent(row.value, total)}`}
                  className="flex flex-col gap-2 rounded-(--sb-radius) px-(--sb-inset) py-2.5 outline-none transition-colors duration-150 ease-out hover:bg-foreground/[0.025] focus-visible:ring-2 focus-visible:ring-ring/50 motion-reduce:transition-none"
                />
              }
            >
              <span className="flex items-baseline justify-between gap-4">
                <span className="truncate">{row.label}</span>
                <span className="tabular-nums">{percent(row.value, total)}</span>
              </span>
              <span className="bg-foreground/[0.05] block h-2">
                <span
                  className="block h-full rounded-r-[4px] bg-(--series-open)"
                  style={{ width: `${Math.max(1, (row.value / Math.max(1, total)) * 100)}%` }}
                />
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {count(row.value)} {unit}
            </TooltipContent>
          </Tooltip>
        </li>
      ))}
    </ul>
  );
};
