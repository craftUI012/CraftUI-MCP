import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";

import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { CRAFTUI_ORIGIN, SITE } from "@/constants/site";
import { TYPE } from "@/constants/typography";
import { cn } from "@/lib/utils";

// The consent page of buyer sign-in (src/server/signin.ts): which app is
// asking, where it sends the user back to, and one button on to craftUI's
// usual sign-in. Also where every sign-in problem lands (?error=).

type Problem = "expired" | "failed" | "no_plan";

interface ConnectData {
  clientName: string | null;
  redirectHost: string | null;
}

const loadSignIn = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data: id }): Promise<ConnectData> => {
    const { env } = await import("cloudflare:workers");
    const { readPending } = await import("@/src/server/signin");
    const pending = await readPending(env.OAUTH_KV, id);
    return {
      clientName: pending?.clientName ?? null,
      redirectHost: pending?.redirectHost ?? null,
    };
  });

const PROBLEMS: Record<Problem, { body: string; title: string }> = {
  expired: {
    body: "Sign-in links last 15 minutes and work in the browser they were opened in. Start again from your editor.",
    title: "This sign-in has expired",
  },
  failed: {
    body: "craftUI couldn't confirm the sign-in. Start again from your editor; if it keeps happening, write to us.",
    title: "Sign-in didn't finish",
  },
  no_plan: {
    body: "This address is for craftUI buyers. Your account has no plan or purchase yet. Free items work without signing in at the open address below; a plan unlocks every paid item here.",
    title: "No craftUI plan on this account",
  },
};

const ConnectPage = () => {
  const { id } = Route.useParams();
  const { error } = Route.useSearch();
  const data = Route.useLoaderData();
  const problem = error ?? (data.clientName ? null : "expired");

  return (
    <div className="bg-background min-h-svh">
      <header className="flex h-(--header-height) items-center px-6">
        <a className="flex items-center gap-2 font-medium" href="/">
          <LogoMark className="size-6" />
          {SITE.NAME}
        </a>
      </header>
      <main className="mx-auto flex max-w-xl flex-col items-start gap-6 px-6 py-24">
        {problem ? (
          <>
            <h1 className={cn(TYPE.headingSection, "font-medium")}>
              {PROBLEMS[problem].title}
            </h1>
            <p className={cn(TYPE.pageLead, "text-muted-foreground")}>
              {PROBLEMS[problem].body}
            </p>
            {problem === "no_plan" ? (
              <div className="flex flex-col items-start gap-4">
                <code className="bg-muted rounded-md px-3 py-2">
                  https://mcp.craftui.space/mcp
                </code>
                <Button
                  nativeButton={false}
                  render={
                    <a
                      href={`${CRAFTUI_ORIGIN}/pricing?utm_source=mcp&utm_medium=mcp&utm_campaign=craftui-mcp&utm_content=sign-in`}
                    />
                  }
                >
                  See plans
                </Button>
              </div>
            ) : null}
          </>
        ) : (
          <>
            <h1 className={cn(TYPE.headingSection, "font-medium")}>
              Sign in to use your craftUI items in {data.clientName}
            </h1>
            <p className={cn(TYPE.pageLead, "text-muted-foreground")}>
              {data.clientName} will get the code and design notes of the
              paid items your plan covers, and see which plan you have.
              Nothing else on your account.
            </p>
            <p className="text-muted-foreground">
              After signing in you go back to{" "}
              <strong className="text-foreground font-medium">
                {data.redirectHost}
              </strong>
              . Only continue if you started this from your editor.
            </p>
            <form action="/authorize/continue" method="post">
              <input name="id" type="hidden" value={id} />
              <Button size="lg" type="submit">
                Continue with craftUI
              </Button>
            </form>
          </>
        )}
      </main>
    </div>
  );
};

export const Route = createFileRoute("/connect/$id")({
  component: ConnectPage,
  head: () => ({
    meta: [
      { title: `Sign in · ${SITE.NAME}` },
      { content: "noindex, nofollow", name: "robots" },
    ],
  }),
  loader: ({ params }) => loadSignIn({ data: params.id }),
  validateSearch: (search: Record<string, unknown>): { error?: Problem } => {
    const error = search.error;
    return error === "expired" || error === "failed" || error === "no_plan"
      ? { error }
      : {};
  },
});
