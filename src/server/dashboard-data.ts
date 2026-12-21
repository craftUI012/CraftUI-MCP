import type { Db, Document } from "mongodb";

import { getCatalog } from "./catalog";
import { hasDatabase, withDb } from "./db";

// What the dashboard's eight pages read from `mcp_events` (one record per
// tool call, src/server/events.ts). Every query takes the same scope: the
// last N days and which address (both, craftUI at /mcp, craftUI-Pro at
// /mcp/pro: a record from craftUI-Pro carries the buyer's userId).
//
// Texts (query, goal, change, error) are compared trimmed and lower-cased,
// so "Pricing page" and "pricing page " count as one. Days are UTC.
// Indexes: craftUI's lib/db/indexes.mjs (`mcp_events`: at, tool + at, item + at).

export const RANGES = [7, 30, 90] as const;
export type RangeDays = (typeof RANGES)[number];
export const SERVERS = ["all", "open", "pro"] as const;
export type ServerScope = (typeof SERVERS)[number];

export interface Scope {
  days: RangeDays;
  server: ServerScope;
}

const ROW_LIMIT = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

const startOfDay = (date: Date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

/** The scope's window: whole UTC days, today included. */
const windowOf = (days: number, offsetDays = 0) => {
  const end = new Date(startOfDay(new Date()).getTime() + DAY_MS - offsetDays * DAY_MS);
  return { end, start: new Date(end.getTime() - days * DAY_MS) };
};

const matchOf = (scope: Scope, offsetDays = 0, extra: Document = {}) => {
  const { end, start } = windowOf(scope.days, offsetDays);
  const server =
    scope.server === "open"
      ? { userId: { $exists: false } }
      : scope.server === "pro"
        ? { userId: { $exists: true } }
        : {};
  return { at: { $gte: start, $lt: end }, ...server, ...extra };
};

const normalized = (field: string) => ({
  $trim: { input: { $toLower: `$${field}` } },
});

const events = (db: Db) => db.collection("mcp_events");

const read = async <T>(empty: T, use: (db: Db) => Promise<T>) =>
  hasDatabase() ? withDb(use) : empty;

/** name → title, paid, library, from craftUI's catalog (cached). */
const itemInfo = async () => {
  const catalog = await getCatalog().catch(() => null);
  return new Map(
    (catalog?.items ?? []).map((item) => [
      item.name,
      { library: item.library, paid: item.paid, title: item.title },
    ])
  );
};

const dayKeys = (days: number) => {
  const { start } = windowOf(days);
  return Array.from({ length: days }, (_, index) =>
    new Date(start.getTime() + index * DAY_MS).toISOString().slice(0, 10)
  );
};

const TOOL_CALLS = { tool: { $ne: "initialize" } };

// --- Overview ----------------------------------------------------------------

export interface OverviewData {
  buyers: number;
  calls: number;
  callsBefore: number;
  callersPerDay: number;
  codeGiven: number;
  days: { day: string; open: number; pro: number }[];
  editors: { calls: number; callers: number; name: string }[];
  pitches: number;
  tools: { calls: number; errors: number; medianMs: number; name: string }[];
}

export const overview = (scope: Scope) =>
  read<OverviewData>(
    {
      buyers: 0,
      calls: 0,
      callersPerDay: 0,
      callsBefore: 0,
      codeGiven: 0,
      days: dayKeys(scope.days).map((day) => ({ day, open: 0, pro: 0 })),
      editors: [],
      pitches: 0,
      tools: [],
    },
    async (db) => {
      // `initialize` is an editor connecting, not a call: it's left out of
      // every count here (it still names the editor on later calls).
      const match = matchOf(scope, 0, TOOL_CALLS);
      const [facets] = await events(db)
        .aggregate([
          { $match: match },
          {
            $facet: {
              buyers: [
                { $match: { userId: { $exists: true } } },
                { $group: { _id: "$userId" } },
                { $count: "n" },
              ],
              calls: [{ $count: "n" }],
              callerDays: [
                {
                  $group: {
                    _id: {
                      day: { $dateToString: { date: "$at", format: "%Y-%m-%d" } },
                      visitor: "$visitor",
                    },
                  },
                },
                { $count: "n" },
              ],
              code: [
                { $match: { gated: false, ok: true, tool: "get_item" } },
                { $count: "n" },
              ],
              days: [
                {
                  $group: {
                    _id: {
                      day: { $dateToString: { date: "$at", format: "%Y-%m-%d" } },
                      pro: { $gt: ["$userId", null] },
                    },
                    n: { $sum: 1 },
                  },
                },
              ],
              editors: [
                {
                  $group: {
                    _id: { $ifNull: ["$client", ""] },
                    calls: { $sum: 1 },
                    visitors: { $addToSet: "$visitor" },
                  },
                },
                { $sort: { calls: -1 } },
                { $limit: 12 },
              ],
              pitches: [{ $match: { gated: true } }, { $count: "n" }],
              tools: [
                {
                  $group: {
                    _id: "$tool",
                    calls: { $sum: 1 },
                    durations: { $push: "$durationMs" },
                    errors: { $sum: { $cond: ["$ok", 0, 1] } },
                  },
                },
                { $sort: { calls: -1 } },
              ],
            },
          },
        ])
        .toArray();
      const callsBefore = await events(db).countDocuments(
        matchOf(scope, scope.days, TOOL_CALLS)
      );
      const count = (key: string) =>
        (facets?.[key] as { n: number }[] | undefined)?.[0]?.n ?? 0;
      const byDay = new Map<string, { open: number; pro: number }>();
      for (const row of facets?.days ?? []) {
        const entry = byDay.get(row._id.day) ?? { open: 0, pro: 0 };
        entry[row._id.pro ? "pro" : "open"] += row.n;
        byDay.set(row._id.day, entry);
      }
      const median = (values: number[]) => {
        const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
        return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
      };
      return {
        buyers: count("buyers"),
        calls: count("calls"),
        callersPerDay: Math.round((count("callerDays") / scope.days) * 10) / 10,
        callsBefore,
        codeGiven: count("code"),
        days: dayKeys(scope.days).map((day) => ({
          day,
          ...(byDay.get(day) ?? { open: 0, pro: 0 }),
        })),
        editors: (facets?.editors ?? []).map(
          (row: { _id: string; calls: number; visitors: string[] }) => ({
            calls: row.calls,
            callers: row.visitors.length,
            name: row._id,
          })
        ),
        pitches: count("pitches"),
        tools: (facets?.tools ?? []).map(
          (row: { _id: string; calls: number; durations: number[]; errors: number }) => ({
            calls: row.calls,
            errors: row.errors,
            medianMs: median(row.durations),
            name: row._id,
          })
        ),
      };
    }
  );

// --- Searches ------------------------------------------------------------------

export interface SearchRow {
  callers: number;
  last: string;
  results: number;
  text: string;
  times: number;
}

export interface SearchesData {
  nothing: SearchRow[];
  top: SearchRow[];
  total: number;
}

const searchRows = (db: Db, match: Document) =>
  events(db)
    .aggregate<{
      _id: string;
      last: Date;
      results: number;
      times: number;
      visitors: string[];
    }>([
      { $match: match },
      {
        $group: {
          _id: normalized("query"),
          last: { $max: "$at" },
          results: { $avg: "$resultCount" },
          times: { $sum: 1 },
          visitors: { $addToSet: "$visitor" },
        },
      },
      { $match: { _id: { $ne: "" } } },
      { $sort: { times: -1, last: -1 } },
      { $limit: ROW_LIMIT },
    ])
    .toArray()
    .then((rows) =>
      rows.map((row) => ({
        callers: row.visitors.length,
        last: row.last.toISOString(),
        results: Math.round(row.results ?? 0),
        text: row._id,
        times: row.times,
      }))
    );

export const searches = (scope: Scope) =>
  read<SearchesData>({ nothing: [], top: [], total: 0 }, async (db) => {
    const base = matchOf(scope, 0, {
      query: { $exists: true },
      tool: "search_items",
    });
    const [nothing, top, total] = await Promise.all([
      searchRows(db, { ...base, resultCount: 0 }),
      searchRows(db, base),
      events(db).countDocuments(base),
    ]);
    return { nothing, top, total };
  });

// --- Items -------------------------------------------------------------------

export interface ItemRow {
  code: number;
  found: number;
  library: string;
  name: string;
  paid: boolean;
  pitched: number;
  problems: number;
  title: string;
  tweaks: number;
}

export const items = (scope: Scope) =>
  read<ItemRow[]>([], async (db) => {
    const match = matchOf(scope);
    const [found, used, info] = await Promise.all([
      events(db)
        .aggregate<{ _id: string; n: number }>([
          { $match: { ...match, itemsReturned: { $exists: true }, tool: "search_items" } },
          { $unwind: "$itemsReturned" },
          { $group: { _id: "$itemsReturned", n: { $sum: 1 } } },
        ])
        .toArray(),
      events(db)
        .aggregate<{
          _id: string;
          code: number;
          pitched: number;
          problems: number;
          tweaks: number;
        }>([
          {
            $match: {
              ...match,
              item: { $exists: true },
              tool: { $in: ["get_item", "get_tweak_guide", "report_problem"] },
            },
          },
          {
            $group: {
              _id: "$item",
              code: {
                $sum: {
                  $cond: [
                    { $and: [{ $eq: ["$tool", "get_item"] }, { $eq: ["$gated", false] }] },
                    1,
                    0,
                  ],
                },
              },
              pitched: {
                $sum: {
                  $cond: [
                    { $and: [{ $eq: ["$tool", "get_item"] }, { $eq: ["$gated", true] }] },
                    1,
                    0,
                  ],
                },
              },
              problems: {
                $sum: { $cond: [{ $eq: ["$tool", "report_problem"] }, 1, 0] },
              },
              tweaks: {
                $sum: { $cond: [{ $eq: ["$tool", "get_tweak_guide"] }, 1, 0] },
              },
            },
          },
        ])
        .toArray(),
      itemInfo(),
    ]);
    const rows = new Map<string, ItemRow>();
    const row = (name: string) => {
      const known = info.get(name);
      const existing = rows.get(name) ?? {
        code: 0,
        found: 0,
        library: known?.library ?? "",
        name,
        paid: known?.paid ?? false,
        pitched: 0,
        problems: 0,
        title: known?.title ?? name,
        tweaks: 0,
      };
      rows.set(name, existing);
      return existing;
    };
    for (const entry of found) {
      row(entry._id).found = entry.n;
    }
    for (const entry of used) {
      Object.assign(row(entry._id), {
        code: entry.code,
        pitched: entry.pitched,
        problems: entry.problems,
        tweaks: entry.tweaks,
      });
    }
    return [...rows.values()]
      .sort(
        (a, b) =>
          b.code + b.pitched - (a.code + a.pitched) || b.found - a.found
      )
      .slice(0, 100);
  });

// --- Paid interest ---------------------------------------------------------------

export interface PaidRow {
  callers: number;
  last: string;
  name: string;
  pitches: number;
  taken: number;
  title: string;
}

export interface PaidData {
  callers: number;
  pitches: number;
  rows: PaidRow[];
  taken: number;
}

export const paid = (scope: Scope) =>
  read<PaidData>({ callers: 0, pitches: 0, rows: [], taken: 0 }, async (db) => {
    const match = matchOf(scope, 0, {
      item: { $exists: true },
      paid: true,
      tool: { $in: ["get_item", "get_tweak_guide"] },
    });
    const pitchMatch = matchOf(scope, 0, { gated: true });
    const [grouped, callers, info] = await Promise.all([
      events(db)
        .aggregate<{
          _id: string;
          last: Date;
          pitches: number;
          taken: number;
          visitors: string[];
        }>([
          { $match: { $or: [match, pitchMatch] } },
          {
            $group: {
              _id: "$item",
              last: { $max: "$at" },
              pitches: { $sum: { $cond: [{ $eq: ["$gated", true] }, 1, 0] } },
              taken: {
                $sum: {
                  $cond: [
                    { $and: [{ $eq: ["$tool", "get_item"] }, { $eq: ["$gated", false] }] },
                    1,
                    0,
                  ],
                },
              },
              visitors: {
                $addToSet: { $cond: [{ $eq: ["$gated", true] }, "$visitor", "$$REMOVE"] },
              },
            },
          },
          { $sort: { pitches: -1, taken: -1 } },
          { $limit: ROW_LIMIT },
        ])
        .toArray(),
      events(db).distinct("visitor", pitchMatch),
      itemInfo(),
    ]);
    const rows = grouped.map((row) => ({
      callers: row.visitors.length,
      last: row.last.toISOString(),
      name: row._id,
      pitches: row.pitches,
      taken: row.taken,
      title: info.get(row._id)?.title ?? row._id,
    }));
    return {
      callers: callers.length,
      pitches: rows.reduce((sum, row) => sum + row.pitches, 0),
      rows,
      taken: rows.reduce((sum, row) => sum + row.taken, 0),
    };
  });

// --- Tweaks --------------------------------------------------------------------

export interface TweakRow {
  change: string;
  item: string;
  last: string;
  times: number;
  title: string;
}

export const tweaks = (scope: Scope) =>
  read<TweakRow[]>([], async (db) => {
    const [rows, info] = await Promise.all([
      events(db)
        .aggregate<{ _id: { change: string; item: string }; last: Date; times: number }>([
          {
            $match: matchOf(scope, 0, {
              change: { $exists: true },
              tool: "get_tweak_guide",
            }),
          },
          {
            $group: {
              _id: { change: normalized("change"), item: "$item" },
              last: { $max: "$at" },
              times: { $sum: 1 },
            },
          },
          { $sort: { times: -1, last: -1 } },
          { $limit: ROW_LIMIT * 2 },
        ])
        .toArray(),
      itemInfo(),
    ]);
    return rows.map((row) => ({
      change: row._id.change,
      item: row._id.item,
      last: row.last.toISOString(),
      times: row.times,
      title: info.get(row._id.item)?.title ?? row._id.item ?? "",
    }));
  });

// --- Problems --------------------------------------------------------------------

export interface ProblemRow {
  error: string;
  fixes: string[];
  framework: string;
  item: string;
  last: string;
  shadcnBase: string;
  stage: string;
  tailwind: string;
  times: number;
  title: string;
}

export interface ServerErrorRow {
  kind: string;
  last: string;
  times: number;
  tool: string;
}

export interface ProblemsData {
  reports: ProblemRow[];
  serverErrors: ServerErrorRow[];
}

export const problems = (scope: Scope) =>
  read<ProblemsData>({ reports: [], serverErrors: [] }, async (db) => {
    const [reports, serverErrors, info] = await Promise.all([
      events(db)
        .aggregate<{
          _id: Record<string, string | null>;
          error: string;
          fixes: string[][];
          last: Date;
          times: number;
        }>([
          { $match: matchOf(scope, 0, { tool: "report_problem" }) },
          { $sort: { at: -1 } },
          {
            $group: {
              _id: {
                framework: "$framework",
                item: "$item",
                shadcnBase: "$shadcnBase",
                stage: "$stage",
                tailwind: "$tailwind",
              },
              error: { $first: "$error" },
              fixes: { $addToSet: "$fixes" },
              last: { $max: "$at" },
              times: { $sum: 1 },
            },
          },
          { $sort: { times: -1, last: -1 } },
          { $limit: ROW_LIMIT },
        ])
        .toArray(),
      events(db)
        .aggregate<{ _id: { kind: string; tool: string }; last: Date; times: number }>([
          {
            $match: matchOf(scope, 0, {
              errorKind: { $in: ["server_error", "site_unavailable"] },
            }),
          },
          {
            $group: {
              _id: { kind: "$errorKind", tool: "$tool" },
              last: { $max: "$at" },
              times: { $sum: 1 },
            },
          },
          { $sort: { times: -1 } },
        ])
        .toArray(),
      itemInfo(),
    ]);
    return {
      reports: reports.map((row) => ({
        error: row.error ?? "",
        fixes: [...new Set(row.fixes.flat().filter(Boolean))],
        framework: row._id.framework ?? "",
        item: row._id.item ?? "",
        last: row.last.toISOString(),
        shadcnBase: row._id.shadcnBase ?? "",
        stage: row._id.stage ?? "",
        tailwind: row._id.tailwind ?? "",
        times: row.times,
        title: info.get(row._id.item ?? "")?.title ?? row._id.item ?? "",
      })),
      serverErrors: serverErrors.map((row) => ({
        kind: row._id.kind,
        last: row.last.toISOString(),
        times: row.times,
        tool: row._id.tool,
      })),
    };
  });

// --- Goals ---------------------------------------------------------------------

export interface GoalRow {
  callers: number;
  items: { name: string; title: string }[];
  last: string;
  text: string;
  times: number;
}

export const goals = (scope: Scope) =>
  read<GoalRow[]>([], async (db) => {
    const [rows, info] = await Promise.all([
      events(db)
        .aggregate<{
          _id: string;
          items: (string | null)[];
          last: Date;
          times: number;
          visitors: string[];
        }>([
          { $match: matchOf(scope, 0, { goal: { $exists: true } }) },
          {
            $group: {
              _id: normalized("goal"),
              items: {
                $addToSet: {
                  $cond: [{ $eq: ["$tool", "get_item"] }, "$item", null],
                },
              },
              last: { $max: "$at" },
              times: { $sum: 1 },
              visitors: { $addToSet: "$visitor" },
            },
          },
          { $match: { _id: { $ne: "" } } },
          { $sort: { times: -1, last: -1 } },
          { $limit: ROW_LIMIT },
        ])
        .toArray(),
      itemInfo(),
    ]);
    return rows.map((row) => ({
      callers: row.visitors.length,
      items: row.items
        .filter((name): name is string => Boolean(name))
        .slice(0, 3)
        .map((name) => ({ name, title: info.get(name)?.title ?? name })),
      last: row.last.toISOString(),
      text: row._id,
      times: row.times,
    }));
  });

// --- Setups --------------------------------------------------------------------

export interface SetupShare {
  callers: number;
  value: string;
}

export interface SetupsData {
  framework: SetupShare[];
  reported: number;
  shadcnBase: SetupShare[];
  tailwind: SetupShare[];
}

/** One caller counts once per day per value, so a busy session doesn't
 *  outweigh ten people. */
const shareOf = (db: Db, match: Document, field: string) =>
  events(db)
    .aggregate<{ _id: string; n: number }>([
      { $match: { ...match, [field]: { $exists: true, $ne: "" } } },
      {
        $group: {
          _id: {
            day: { $dateToString: { date: "$at", format: "%Y-%m-%d" } },
            value: normalized(field),
            visitor: "$visitor",
          },
        },
      },
      { $group: { _id: "$_id.value", n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $limit: 8 },
    ])
    .toArray()
    .then((rows) => rows.map((row) => ({ callers: row.n, value: row._id })));

export const setups = (scope: Scope) =>
  read<SetupsData>(
    { framework: [], reported: 0, shadcnBase: [], tailwind: [] },
    async (db) => {
      const match = matchOf(scope);
      const [framework, tailwind, shadcnBase, reported] = await Promise.all([
        shareOf(db, match, "framework"),
        shareOf(db, match, "tailwind"),
        shareOf(db, match, "shadcnBase"),
        events(db)
          .aggregate([
            {
              $match: {
                ...match,
                $or: [
                  { framework: { $exists: true } },
                  { tailwind: { $exists: true } },
                  { shadcnBase: { $exists: true } },
                ],
              },
            },
            {
              $group: {
                _id: {
                  day: { $dateToString: { date: "$at", format: "%Y-%m-%d" } },
                  visitor: "$visitor",
                },
              },
            },
            { $count: "n" },
          ])
          .toArray()
          .then((rows) => (rows[0]?.n as number | undefined) ?? 0),
      ]);
      return { framework, reported, shadcnBase, tailwind };
    }
  );
