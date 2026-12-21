import type * as React from "react";

import { cn } from "@/lib/utils";

/* ─────────────────────────────────────────────────────────
 * DASHBOARD PIECES: the page sits on the sidebar's window tint, like the
 * block's own page (registry/blocks/inset-sidebar/DESIGN.md). No cards,
 * no dividers: sections are grouped by space.
 *
 * TEXT ON THE LINE, BACKGROUNDS BLEED. The top bar's title starts at
 * P + pₓ from the page's edge (--sb-pad + --sb-inset). Every text edge on
 * the page starts there too; a background (a table's header band, a row's
 * hover) starts at P, reaching pₓ further out.
 *
 * TYPE: 20/18/16, two weights.
 *   figure  20/500  the numbers in a figure row
 *   title   18/500  a section's name
 *   body    16/400  everything else (names 16/500 where a row needs one)
 * ───────────────────────────────────────────────────────── */

export const TEXT = {
  body: "text-base font-normal",
  figure: "text-xl font-medium",
  label: "text-base font-medium",
  title: "text-lg font-medium",
};

/** Puts text on the page's text line (P + pₓ from the edge). */
export const INSET = "px-(--sb-inset)";

/** A page: P at the sides, sections h apart. */
export const Page = ({ children }: { children: React.ReactNode }) => (
  <div className="flex flex-col gap-10 px-(--sb-pad) pb-16">{children}</div>
);

/** A section: its title (and an optional line under it), then its content. */
export const Section = ({
  title,
  description,
  aside,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <section className="flex min-w-0 flex-col gap-4">
    <div className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-1", INSET)}>
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className={TEXT.title}>{title}</h2>
        {description ? (
          <p className={cn(TEXT.body, "text-muted-foreground")}>{description}</p>
        ) : null}
      </div>
      {aside}
    </div>
    {children}
  </section>
);

export interface Figure {
  label: string;
  value: string;
  /** A short line under the value, e.g. "+12% on the 30 days before". */
  note?: React.ReactNode;
}

/** A row of figures: label over value, no boxes. */
export const Figures = ({ figures }: { figures: Figure[] }) => (
  <dl
    className={cn(
      "grid grid-cols-2 gap-x-6 gap-y-6 md:grid-cols-3 xl:grid-cols-5",
      INSET
    )}
  >
    {figures.map((figure) => (
      <div key={figure.label} className="flex min-w-0 flex-col gap-1">
        <dt className={cn(TEXT.body, "text-muted-foreground")}>{figure.label}</dt>
        <dd className={TEXT.figure}>{figure.value}</dd>
        {figure.note ? (
          <dd className={cn(TEXT.body, "text-muted-foreground")}>{figure.note}</dd>
        ) : null}
      </div>
    ))}
  </dl>
);

export interface Column<Row> {
  header: string;
  /** Numbers align right, in tabular figures. */
  numeric?: boolean;
  /** Grows to take the room left (one column per table). */
  grow?: boolean;
  render: (row: Row) => React.ReactNode;
}

const ZEROES = new Set(["0", "0%", "None", "–"]);

/** Records as a table: a tinted header band, no row rules, numbers right.
 *  The band and the row hover start at P; cell text on the text line. */
export const DataTable = <Row,>({
  caption,
  columns,
  rows,
  rowKey,
  empty,
  minWidth = "40rem",
}: {
  caption: string;
  /** Below this the table scrolls sideways instead of squeezing. */
  minWidth?: string;
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  empty: string;
}) => (
  <div className="no-scrollbar overflow-x-auto">
    <table
      className="w-full border-separate border-spacing-0 text-base"
      style={{ minWidth }}
    >
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          {columns.map((column, index) => (
            <th
              key={column.header}
              scope="col"
              className={cn(
                "bg-foreground/[0.04] h-10 px-(--sb-inset) font-normal whitespace-nowrap text-muted-foreground",
                column.numeric ? "text-right" : "text-left",
                column.grow && "w-full",
                index === 0 && "rounded-l-(--sb-radius)",
                index === columns.length - 1 && "rounded-r-(--sb-radius)"
              )}
            >
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td
              colSpan={columns.length}
              className="px-(--sb-inset) py-6 text-muted-foreground"
            >
              {empty}
            </td>
          </tr>
        ) : (
          rows.map((row) => (
            <tr key={rowKey(row)} className="group">
              {columns.map((column, index) => {
                const value = column.render(row);
                return (
                  <td
                    key={column.header}
                    className={cn(
                      "px-(--sb-inset) py-3 align-top transition-colors duration-150 ease-out group-hover:bg-foreground/[0.025] motion-reduce:transition-none",
                      // Only the growing column wraps; the rest stay one line.
                      column.grow ? "" : "whitespace-nowrap",
                      column.numeric ? "text-right tabular-nums" : "text-left",
                      // A zero steps back, so the counts that matter stand out.
                      column.numeric && ZEROES.has(value as string) && "text-muted-foreground",
                      index === 0 && "rounded-l-(--sb-radius)",
                      index === columns.length - 1 && "rounded-r-(--sb-radius)"
                    )}
                  >
                    {value}
                  </td>
                );
              })}
            </tr>
          ))
        )}
      </tbody>
    </table>
  </div>
);

/** An item in a table cell: its title, its registry name under it. */
export const ItemName = ({
  title,
  name,
  paid,
}: {
  title: string;
  name: string;
  paid?: boolean;
}) => (
  <div className="flex min-w-0 flex-col">
    <span className="flex items-center gap-2">
      <span className={cn(TEXT.label, "truncate")}>{title}</span>
      {paid ? (
        <span className="bg-foreground/[0.06] shrink-0 rounded-full px-2 text-base text-muted-foreground">
          Paid
        </span>
      ) : null}
    </span>
    <span className="truncate font-mono text-base text-muted-foreground">{name}</span>
  </div>
);
