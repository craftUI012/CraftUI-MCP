import { createFileRoute, Outlet } from "@tanstack/react-router";

import { loadSession, NOT_SIGNED_IN, scopeFrom } from "@/components/dashboard/api";
import { DashboardShell } from "@/components/dashboard/shell";
import { DashboardSignIn, isProblem } from "@/components/dashboard/sign-in";
import type { SignInProblem } from "@/components/dashboard/sign-in";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Scope } from "@/src/server/dashboard-data";

// /dashboard: the MCP's own analytics, for craftUI admins only
// (src/server/dashboard-auth.ts). The session is read before any page's
// data (beforeLoad runs before the child loaders), and every data function
// checks it again on the server. Never indexed (robots.txt and noindex).

interface DashboardSearch extends Scope {
  problem?: SignInProblem;
}

const Layout = () => {
  const { session } = Route.useRouteContext();
  const search = Route.useSearch();
  if (!session) {
    return <DashboardSignIn problem={search.problem} />;
  }
  return (
    <TooltipProvider>
      <DashboardShell name={session.name} scope={scopeFrom(search)}>
        <Outlet />
      </DashboardShell>
    </TooltipProvider>
  );
};

export const Route = createFileRoute("/dashboard")({
  beforeLoad: async () => ({ session: await loadSession() }),
  component: Layout,
  errorComponent: ({ error }) =>
    (error as Error).message === NOT_SIGNED_IN ? (
      <DashboardSignIn />
    ) : (
      <main className="p-8">
        <p className="text-base">The dashboard couldn't load: {(error as Error).message}</p>
      </main>
    ),
  head: () => ({
    meta: [
      { title: "Dashboard | craftUI MCP" },
      { content: "noindex, nofollow", name: "robots" },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): DashboardSearch => ({
    ...scopeFrom(search),
    ...(isProblem(search.problem) ? { problem: search.problem } : {}),
  }),
});
