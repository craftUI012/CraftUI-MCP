import { createServerFn } from "@tanstack/react-start";

import type {
  GoalRow,
  ItemRow,
  OverviewData,
  PaidData,
  ProblemsData,
  RangeDays,
  Scope,
  SearchesData,
  ServerScope,
  SetupsData,
  TweakRow,
} from "@/src/server/dashboard-data";
import type { DashboardSession } from "@/src/server/dashboard-auth";

// The dashboard's server functions. Each one checks the admin session
// (src/server/dashboard-auth.ts) before reading anything, so a page's data
// can't be fetched without signing in, even by calling the function
// directly.

export const RANGE_OPTIONS: RangeDays[] = [7, 30, 90];
export const SERVER_OPTIONS: { label: string; value: ServerScope }[] = [
  { label: "Both", value: "all" },
  { label: "craftUI", value: "open" },
  { label: "craftUI-Pro", value: "pro" },
];

export const DEFAULT_SCOPE: Scope = { days: 30, server: "all" };

/** Reads ?days= and ?server= leniently: anything else means the default. */
export const scopeFrom = (search: Record<string, unknown>): Scope => {
  const days = Number(search.days);
  const server = String(search.server ?? "");
  return {
    days: (RANGE_OPTIONS as number[]).includes(days)
      ? (days as RangeDays)
      : DEFAULT_SCOPE.days,
    server: SERVER_OPTIONS.some((option) => option.value === server)
      ? (server as ServerScope)
      : DEFAULT_SCOPE.server,
  };
};

const currentSession = async () => {
  const { env } = await import("cloudflare:workers");
  const { getRequestHeader } = await import("@tanstack/react-start/server");
  const { readDashboardSession } = await import("@/src/server/dashboard-auth");
  return readDashboardSession(env.OAUTH_KV, getRequestHeader("cookie") ?? null);
};

export const NOT_SIGNED_IN = "not_signed_in";

const requireAdmin = async () => {
  if (!(await currentSession())) {
    throw new Error(NOT_SIGNED_IN);
  }
};

export const loadSession = createServerFn({ method: "GET" }).handler(
  async (): Promise<DashboardSession | null> => currentSession()
);

const validScope = (input: unknown) =>
  scopeFrom((input ?? {}) as Record<string, unknown>);

const data = () => import("@/src/server/dashboard-data");

export const loadOverview = createServerFn({ method: "GET" })
  .validator(validScope)
  .handler(async ({ data: scope }): Promise<OverviewData> => {
    await requireAdmin();
    return (await data()).overview(scope);
  });

export const loadSearches = createServerFn({ method: "GET" })
  .validator(validScope)
  .handler(async ({ data: scope }): Promise<SearchesData> => {
    await requireAdmin();
    return (await data()).searches(scope);
  });

export const loadItems = createServerFn({ method: "GET" })
  .validator(validScope)
  .handler(async ({ data: scope }): Promise<ItemRow[]> => {
    await requireAdmin();
    return (await data()).items(scope);
  });

export const loadPaid = createServerFn({ method: "GET" })
  .validator(validScope)
  .handler(async ({ data: scope }): Promise<PaidData> => {
    await requireAdmin();
    return (await data()).paid(scope);
  });

export const loadTweaks = createServerFn({ method: "GET" })
  .validator(validScope)
  .handler(async ({ data: scope }): Promise<TweakRow[]> => {
    await requireAdmin();
    return (await data()).tweaks(scope);
  });

export const loadProblems = createServerFn({ method: "GET" })
  .validator(validScope)
  .handler(async ({ data: scope }): Promise<ProblemsData> => {
    await requireAdmin();
    return (await data()).problems(scope);
  });

export const loadGoals = createServerFn({ method: "GET" })
  .validator(validScope)
  .handler(async ({ data: scope }): Promise<GoalRow[]> => {
    await requireAdmin();
    return (await data()).goals(scope);
  });

export const loadSetups = createServerFn({ method: "GET" })
  .validator(validScope)
  .handler(async ({ data: scope }): Promise<SetupsData> => {
    await requireAdmin();
    return (await data()).setups(scope);
  });
