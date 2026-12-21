import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { ArrowRightIcon } from "lucide-react";

import { CopyButton } from "@/components/copy-button";
import { ConnectCard } from "@/components/home/connect-card";
import { SessionReplay } from "@/components/home/session-replay";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MCP_SERVERS } from "@/constants/links";
import { SITE } from "@/constants/site";
import { TYPE } from "@/constants/typography";
import { cn } from "@/lib/utils";
import { createPageHead } from "@/seo/head";

// The home page: a replayed Claude Code session first (the product working),
// then the two addresses, the editor setup and the tools, below the fold.

interface HomeTool {
  name: string;
  summary: string;
  title: string;
}

// The tools as craftUI-Pro lists them, asked of the server itself
// (src/server/tools-list.ts), so this list can't go out of date.
const loadTools = createServerFn({ method: "GET" }).handler(
  async (): Promise<HomeTool[]> => {
    const { listTools } = await import("@/src/server/tools-list");
    const { tools } = await listTools({ pro: true });
    return tools.map((tool) => ({
      name: tool.name,
      // The first sentence; the rest is for the editor.
      summary: tool.description.split(/(?<=[a-z)]\.)\s(?=[A-Z])/)[0] ?? "",
      title: tool.title,
    }));
  }
);

const ADDRESSES = [
  {
    name: "craftUI" as const,
    points: [
      "Free, with no account and no sign-in.",
      "Searches every craftUI item.",
      "Free items come with their code and design notes.",
      "Paid items come with a preview and what they include.",
    ],
  },
  {
    name: "craftUI-Pro" as const,
    points: [
      "For craftUI buyers. Your editor signs in once.",
      "Everything craftUI does.",
      "Paid items your plan covers come with their code and DESIGN.md.",
      "Your email and payment details stay with craftUI.",
    ],
  },
];

const SectionHeading = ({
  children,
  description,
}: {
  children: React.ReactNode;
  description: string;
}) => (
  <div className="flex max-w-2xl flex-col gap-3">
    <h2 className={cn(TYPE.headingSection, "font-heading")}>{children}</h2>
    <p className={cn(TYPE.pageLead, "text-muted-foreground")}>{description}</p>
  </div>
);

const Home = () => {
  const tools = Route.useLoaderData();

  return (
    <TooltipProvider>
      <div className="bg-background min-h-svh">
        <SiteHeader />
        <main>
          <section className="container flex flex-col gap-10 pt-10 pb-12 md:gap-12 md:pt-16 md:pb-16">
            <div className="flex max-w-3xl flex-col items-start gap-6">
              <h1 className={cn(TYPE.headingHero, "font-heading")}>
                craftUI, inside your AI editor
              </h1>
              <p className={cn(TYPE.pageLead, "text-muted-foreground")}>
                Ask for a section in plain words. Your editor finds it in
                craftUI, installs the code and puts it on your page.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  size="lg"
                  nativeButton={false}
                  render={<a href="#connect" />}
                >
                  Connect your editor
                </Button>
                <div className="bg-muted flex h-10 items-center gap-1 rounded-md pr-1 pl-4">
                  <code className="font-mono text-sm">
                    {MCP_SERVERS.craftUI.url}
                  </code>
                  <CopyButton
                    value={MCP_SERVERS.craftUI.url}
                    size="icon-sm"
                    className="static bg-transparent"
                    aria-label="Copy the address"
                  />
                </div>
              </div>
            </div>
            <SessionReplay />
          </section>

          <section className="container flex flex-col gap-8 py-12 md:py-16">
            <SectionHeading description="Add one or both. craftUI-Pro does everything craftUI does, so buyers only need that one.">
              Two addresses
            </SectionHeading>
            <div className="grid gap-4 md:grid-cols-2">
              {ADDRESSES.map((address) => (
                <div
                  key={address.name}
                  className="bg-muted/60 dark:bg-muted/40 shadow-card flex flex-col gap-5 rounded-xl p-5 md:p-6"
                >
                  <div className="flex flex-col gap-2">
                    <h3 className={cn(TYPE.cardHeader, "font-medium")}>
                      {address.name}
                    </h3>
                    <div className="bg-background flex items-center justify-between gap-2 rounded-md py-1 pr-1 pl-3">
                      <code className="truncate font-mono text-sm">
                        {MCP_SERVERS[address.name].url}
                      </code>
                      <CopyButton
                        value={MCP_SERVERS[address.name].url}
                        size="icon-sm"
                        className="static bg-transparent"
                        aria-label={`Copy the ${address.name} address`}
                      />
                    </div>
                  </div>
                  <ul className="text-muted-foreground flex flex-col gap-2">
                    {address.points.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <Button
              variant="ghost"
              className="-ml-[calc(--spacing(3)+1px)] w-fit"
              nativeButton={false}
              render={<a href="/docs/free-and-paid" />}
            >
              How free and paid work
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </section>

          <section
            id="connect"
            className="container flex scroll-mt-24 flex-col gap-8 py-12 md:py-16"
          >
            <SectionHeading description="One address, no API key. Pick your editor; each has a full guide.">
              Add it to your editor
            </SectionHeading>
            <ConnectCard />
          </section>

          <section className="container flex flex-col gap-8 py-12 md:py-16">
            <SectionHeading description="Your editor picks the tool. You ask in your own words.">
              What your editor can do
            </SectionHeading>
            <dl className="grid gap-x-10 gap-y-8 md:grid-cols-2 lg:grid-cols-3">
              {tools.map((tool) => (
                <div key={tool.name} className="flex flex-col gap-2">
                  <dt className="flex flex-col gap-1">
                    <span className={cn(TYPE.cardHeader, "font-medium")}>
                      {tool.title}
                    </span>
                    <code className="text-muted-foreground font-mono text-sm">
                      {tool.name}
                    </code>
                  </dt>
                  <dd className="text-muted-foreground">{tool.summary}</dd>
                </div>
              ))}
            </dl>
            <Button
              variant="ghost"
              className="-ml-[calc(--spacing(3)+1px)] w-fit"
              nativeButton={false}
              render={<a href="/docs/tools" />}
            >
              Every tool and its inputs
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </section>
        </main>
      </div>
    </TooltipProvider>
  );
};

export const Route = createFileRoute("/")({
  component: Home,
  head: () =>
    createPageHead({
      absoluteTitle: true,
      description: SITE.DESCRIPTION.META,
      ogImage: false,
      path: "/",
      title: SITE.TITLE,
    }),
  loader: () => loadTools(),
});
