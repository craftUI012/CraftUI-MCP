"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/utils";

import { count, day } from "./format";
import { INSET, TEXT } from "./ui";

/* ─────────────────────────────────────────────────────────
 * LINE CHART: calls a day, one line per address.
 *
 *   colour    follows the address, never its rank: craftUI is slot 1
 *             (blue), craftUI-Pro slot 2 (orange), in both modes, from
 *             the dataviz reference palette (validated on this page's
 *             surfaces: #fafafa light, #171717 dark)
 *   marks     2px lines, round joins; the last day's dot r = 4 with a
 *             2px ring in the surface colour; one line alone gets a 10%
 *             wash under it
 *   labels    the last day's value at each line's end (the light orange
 *             is under 3:1 on the surface, so its value is always
 *             written); hidden when the two would collide, then the
 *             legend, the tooltip and the table carry them
 *   grid      solid hairlines one step off the surface, 4 or 5 ticks
 *   hover     a crosshair snaps to the nearest day; one tooltip lists
 *             every line, value first; arrows move it from the keyboard
 *   motion    none: a dashboard is read often, data appears at once
 * ───────────────────────────────────────────────────────── */

export type SeriesKey = "open" | "pro";

export const SERIES: Record<SeriesKey, { label: string; color: string }> = {
  open: { color: "var(--series-open)", label: "craftUI" },
  pro: { color: "var(--series-pro)", label: "craftUI-Pro" },
};

/** Put on an ancestor: the two series colours, light and dark. */
export const SERIES_VARS =
  "[--series-open:#257de0] [--series-pro:#f47230] dark:[--series-open:#338ced] dark:[--series-pro:#e76624]";

export interface DayPoint {
  day: string;
  open: number;
  pro: number;
}

const HEIGHT = 240;
const AXIS_BAND = 36;
const TOP = 12;
const LEFT = 48;
const RIGHT = 56;

/** A round step for the y axis: 1, 2 or 5 × 10ⁿ, about four ticks, never
 *  under 1 (calls are whole). */
const niceStep = (max: number) => {
  const rough = Math.max(1, max) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough);
  return Math.max(1, step ?? power * 10);
};

export const LineChart = ({
  data,
  series,
  title,
}: {
  data: DayPoint[];
  series: SeriesKey[];
  title: string;
}) => {
  const box = useRef<HTMLDivElement>(null);
  // Unknown until measured: the server can't know it, and drawing at a
  // guess would jump once the page is live. The box holds its height.
  const [width, setWidth] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const tableId = useId();

  useEffect(() => {
    const element = box.current;
    if (!element) {
      return;
    }
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(280, entry.contentRect.width))
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const plotWidth = (width ?? 0) - LEFT - RIGHT;
  const plotHeight = HEIGHT - TOP - AXIS_BAND;
  const max = Math.max(1, ...data.flatMap((point) => series.map((key) => point[key])));
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const x = (index: number) =>
    LEFT + (data.length > 1 ? (index / (data.length - 1)) * plotWidth : plotWidth / 2);
  const y = (value: number) => TOP + plotHeight - (value / top) * plotHeight;

  const paths = useMemo(
    () =>
      Object.fromEntries(
        series.map((key) => [
          key,
          data.map((point, index) => `${index ? "L" : "M"}${x(index)},${y(point[key])}`).join(""),
        ])
      ) as Record<SeriesKey, string>,
    // x and y follow width and top.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, series, width, top]
  );

  // Day labels: as many as fit at about 6rem each, always the last day.
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(plotWidth / 96))));
  const xLabels = data
    .map((point, index) => ({ index, point }))
    .filter(({ index }) => (data.length - 1 - index) % labelEvery === 0);

  const last = data.length - 1;
  const ends = series.map((key) => ({ key, y: y(data[last]?.[key] ?? 0) }));
  const collide = ends.length === 2 && Math.abs(ends[0].y - ends[1].y) < 22;

  const pick = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || data.length === 0) {
      return;
    }
    const relative = (clientX - rect.left - LEFT) / Math.max(1, plotWidth);
    setHover(Math.min(last, Math.max(0, Math.round(relative * last))));
  };

  const onKey = (event: React.KeyboardEvent) => {
    const current = hover ?? last;
    const next =
      event.key === "ArrowLeft"
        ? current - 1
        : event.key === "ArrowRight"
          ? current + 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next !== null) {
      event.preventDefault();
      setHover(Math.min(last, Math.max(0, next)));
    }
  };

  const point = hover === null ? null : data[hover];
  const total = (key: SeriesKey) => data.reduce((sum, p) => sum + p[key], 0);

  return (
    <div className="flex flex-col gap-3">
      <div className={cn("flex flex-wrap items-center gap-x-5 gap-y-1", INSET)}>
        {series.map((key) => (
          <span key={key} className="flex items-center gap-2 text-muted-foreground">
            <span
              aria-hidden
              className="h-0.5 w-3 rounded-full"
              style={{ background: SERIES[key].color }}
            />
            {SERIES[key].label}
            <span className="text-foreground tabular-nums">{count(total(key))}</span>
          </span>
        ))}
      </div>

      <div
        ref={box}
        role="img"
        aria-label={`${title}. ${series
          .map((key) => `${SERIES[key].label}: ${count(total(key))} calls`)
          .join(", ")}. Use the arrow keys to read each day.`}
        aria-describedby={tableId}
        tabIndex={0}
        onPointerMove={(event) => pick(event.clientX)}
        onPointerLeave={() => setHover(null)}
        onFocus={() => setHover(last)}
        onBlur={() => setHover(null)}
        onKeyDown={onKey}
        className="relative rounded-(--sb-radius) outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        style={{ height: HEIGHT }}
      >
        {width === null ? null : (
        <svg width={width} height={HEIGHT} className="block overflow-visible" aria-hidden>
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={LEFT}
                x2={LEFT + plotWidth}
                y1={y(tick)}
                y2={y(tick)}
                className="stroke-foreground/[0.08]"
                strokeWidth={1}
                shapeRendering="crispEdges"
              />
              <text
                x={LEFT - 12}
                y={y(tick)}
                dy="0.32em"
                textAnchor="end"
                className="fill-muted-foreground text-base tabular-nums"
              >
                {count(tick)}
              </text>
            </g>
          ))}
          {xLabels.map(({ index, point: p }) => (
            <text
              key={p.day}
              x={x(index)}
              y={HEIGHT - 10}
              textAnchor={index === last ? "end" : index === 0 ? "start" : "middle"}
              className="fill-muted-foreground text-base"
            >
              {day(p.day)}
            </text>
          ))}
          {series.length === 1 ? (
            <path
              d={`${paths[series[0]]}L${x(last)},${y(0)}L${x(0)},${y(0)}Z`}
              fill={SERIES[series[0]].color}
              fillOpacity={0.1}
            />
          ) : null}
          {hover !== null ? (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={TOP}
              y2={TOP + plotHeight}
              className="stroke-foreground/25"
              strokeWidth={1}
              shapeRendering="crispEdges"
            />
          ) : null}
          {series.map((key) => (
            <path
              key={key}
              d={paths[key]}
              fill="none"
              stroke={SERIES[key].color}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {series.map((key) => {
            const at = hover ?? last;
            return (
              <circle
                key={key}
                cx={x(at)}
                cy={y(data[at]?.[key] ?? 0)}
                r={4}
                fill={SERIES[key].color}
                className="stroke-sidebar"
                strokeWidth={2}
              />
            );
          })}
          {collide
            ? null
            : ends.map(({ key, y: endY }) => (
                <text
                  key={key}
                  x={x(last) + 10}
                  y={endY}
                  dy="0.32em"
                  className="fill-foreground text-base tabular-nums"
                >
                  {count(data[last]?.[key] ?? 0)}
                </text>
              ))}
        </svg>
        )}

        {point && hover !== null && width !== null ? (
          <div
            aria-hidden
            className="bg-popover text-popover-foreground pointer-events-none absolute top-0 z-10 flex min-w-40 flex-col gap-1.5 rounded-lg px-3 py-2 shadow-[0_1px_2px_0_oklch(0_0_0/0.06),0_4px_12px_-2px_oklch(0_0_0/0.12)] dark:shadow-[0_0_0_1px_oklch(1_0_0/0.08),0_8px_20px_-4px_oklch(0_0_0/0.5)]"
            style={{
              left: Math.min(Math.max(x(hover) + 12, 0), width - 176),
            }}
          >
            <span className="text-muted-foreground">{day(point.day)}</span>
            {series.map((key) => (
              <span key={key} className="flex items-center gap-2">
                <span
                  className="h-0.5 w-3 rounded-full"
                  style={{ background: SERIES[key].color }}
                />
                <span className={cn(TEXT.label, "tabular-nums")}>{count(point[key])}</span>
                <span className="text-muted-foreground">{SERIES[key].label}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <div className={INSET}>
        <button
          type="button"
          aria-expanded={showTable}
          aria-controls={tableId}
          onClick={() => setShowTable((open) => !open)}
          className="text-muted-foreground hover:text-foreground rounded-sm transition-colors duration-150 ease-out outline-none focus-visible:ring-2 focus-visible:ring-ring/50 motion-reduce:transition-none"
        >
          {showTable ? "Hide the table" : "Show as a table"}
        </button>
      </div>
      <div id={tableId} className={showTable ? "" : "sr-only"}>
        <table className={cn("text-base", INSET)}>
          <caption className="sr-only">{title}, by day</caption>
          <thead>
            <tr>
              <th scope="col" className="pr-8 pb-2 text-left font-normal text-muted-foreground">
                Day
              </th>
              {series.map((key) => (
                <th
                  key={key}
                  scope="col"
                  className="pr-8 pb-2 text-right font-normal text-muted-foreground"
                >
                  {SERIES[key].label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((p) => (
              <tr key={p.day}>
                <th scope="row" className="pr-8 py-1 text-left font-normal">
                  {day(p.day)}
                </th>
                {series.map((key) => (
                  <td key={key} className="pr-8 py-1 text-right tabular-nums">
                    {count(p[key])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
