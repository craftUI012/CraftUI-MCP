import { createFileRoute } from "@tanstack/react-router";

import { LogoMark } from "@/components/logo";
import { ModeSwitcher } from "@/components/mode-switcher";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CRAFTUI_ORIGIN, SITE } from "@/constants/site";
import { TYPE } from "@/constants/typography";
import { cn } from "@/lib/utils";
import { createPageHead } from "@/seo/head";

// Phase 0 placeholder: craftUI's brand layer on TanStack Start. The real home
// page comes in phase 4.
const Home = () => (
  <TooltipProvider>
    <div className="bg-background min-h-svh">
      <header className="flex h-(--header-height) items-center justify-between px-6">
        <a href="/" className="flex items-center gap-2 font-medium">
          <LogoMark className="size-6" />
          {SITE.NAME}
        </a>
        <ModeSwitcher />
      </header>
      <main className="mx-auto flex max-w-2xl flex-col items-start gap-6 px-6 py-24">
        <h1 className={cn(TYPE.headingHero, "font-medium")}>
          craftUI in your AI editor
        </h1>
        <p className={cn(TYPE.pageLead, "text-muted-foreground")}>
          {SITE.DESCRIPTION.SHORT}
        </p>
        <Button nativeButton={false} render={<a href={CRAFTUI_ORIGIN} />}>
          Open craftUI
        </Button>
      </main>
    </div>
  </TooltipProvider>
);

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
});
