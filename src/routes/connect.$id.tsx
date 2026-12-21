import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";

import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { CRAFTUI_ORIGIN, SITE } from "@/constants/site";
import { TYPE } from "@/constants/typography";
import { cn } from "@/lib/utils";
import { createPageHead } from "@/seo/head";

// The consent page of craftUI-Pro sign-in (src/server/signin.ts): which app
// is asking, what it gets, where it sends the user back to, then Continue
// (craftUI's usual sign-in) or Cancel (back to the editor, denied). Also where every sign-in problem lands (?error=).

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
    body: "craftUI-Pro is for craftUI buyers. Your account has no plan or purchase yet. Free items work without signing in at the open address below; a plan unlocks every paid item here.",
    title: "No craftUI plan on this account",
  },
};

// Editors add the server's name in brackets: "Claude Code (craftUI-Pro)".
const appNameOf = (clientName: string) =>
  clientName.replace(/\s*\([^)]*\)\s*$/, "") || clientName;

// An editor on this machine listens on localhost for the answer; naming its
// port means nothing to people, so say what it is. A real website is named.
const isLocal = (host: string) =>
  /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);

const ConnectPage = () => {
  const { id } = Route.useParams();
  const { error } = Route.useSearch();
  const data: ConnectData = Route.useLoaderData();
  const problem = error ?? (data.clientName ? null : "expired");
  const appName = appNameOf(data.clientName ?? "");
  const local = isLocal(data.redirectHost ?? "");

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
              {appName} wants to use your craftUI plan
            </h1>
            <div className="flex flex-col gap-3">
              <p className={cn(TYPE.pageLead, "text-muted-foreground")}>
                Once you sign in, {appName} can:
              </p>
              <ul className={cn(TYPE.pageLead, "flex flex-col gap-2")}>
                <li>Get the code and design notes of the paid items your plan covers</li>
                <li>See which plan you have and when it renews</li>
              </ul>
              <p className={cn(TYPE.pageLead, "text-muted-foreground")}>
                Your email and payment details stay with craftUI.
              </p>
            </div>
            <p className="text-muted-foreground">
              {local ? (
                "You'll sign in on craftui.space, then go back to your editor on this computer."
              ) : (
                <>
                  You'll sign in on craftui.space, then go back to{" "}
                  <strong className="text-foreground font-medium">
                    {data.redirectHost}
                  </strong>
                  . Only continue if you started this from {appName}.
                </>
              )}
            </p>
            <div className="flex items-center gap-3">
              <form action="/authorize/continue" method="post">
                <input name="id" type="hidden" value={id} />
                <Button size="lg" type="submit">
                  Continue with craftUI
                </Button>
              </form>
              <form action="/authorize/cancel" method="post">
                <input name="id" type="hidden" value={id} />
                <Button size="lg" type="submit" variant="ghost">
                  Cancel
                </Button>
              </form>
            </div>
          </>
        )}
      </main>
    </div>
  );
};

export const Route = createFileRoute("/connect/$id")({
  component: ConnectPage,
  head: ({ params }) =>
    createPageHead({
      description: "Sign in to craftUI to use your paid items in your AI editor.",
      noIndex: true,
      ogImage: false,
      path: `/connect/${params.id}`,
      title: "Sign in",
    }),
  loader: ({ params }) => loadSignIn({ data: params.id }),
  validateSearch: (search: Record<string, unknown>): { error?: Problem } => {
    const error = search.error;
    return error === "expired" || error === "failed" || error === "no_plan"
      ? { error }
      : {};
  },
});
