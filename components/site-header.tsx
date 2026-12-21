import { useLocation } from "@tanstack/react-router";
import Link from "next/link";

import { BrandContextMenu } from "@/components/brand-context-menu";
import { LogoMark } from "@/components/logo";
import { ModeSwitcher } from "@/components/mode-switcher";
import { InvertLensGroup } from "@/components/new-hero-section/browse/invert-lens";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { CRAFTUI_ORIGIN, SITE } from "@/constants/site";
import { TYPE } from "@/constants/typography";
import { cn } from "@/lib/utils";

// The top bar, in the markup and classes of craftUI's
// (components/new-hero-section/browse/browse-top-bar.tsx), with the same
// next/link it uses (shims/next-link.tsx on this site): brand on the left
// (right-click copies the logo), the site's pages as quiet links with the
// invert lens on hover, then the theme toggle, a link back to craftUI and
// the one primary action.

const NAV_TYPE = TYPE.cardLabel;

const PAGES = [
  { href: ROUTES.DOCS, label: "Docs" },
  { href: `${ROUTES.DOCS}/tools`, label: "Tools" },
  { href: `${ROUTES.DOCS}/free-and-paid`, label: "Free and paid" },
] as const;

export const SiteHeader = () => {
  const { pathname } = useLocation();
  const isCurrent = (href: string) =>
    href === ROUTES.DOCS ? pathname === href : pathname.startsWith(href);

  return (
    <header className="bg-background/90 sticky top-0 z-40 backdrop-blur [&_button:not(:disabled)]:cursor-pointer">
      <div className="container flex flex-wrap items-center gap-x-6 lg:h-(--header-height) lg:flex-nowrap">
        <BrandContextMenu>
          <Link
            className={cn(
              TYPE.cardLabel,
              "text-foreground focus-visible:ring-ring/50 flex h-(--header-height) shrink-0 items-center gap-2 rounded-md outline-none focus-visible:ring-[3px] lg:h-9"
            )}
            href={ROUTES.HOME}
          >
            <LogoMark className="size-5" />
            {SITE.NAME}
          </Link>
        </BrandContextMenu>

        <nav
          aria-label="Site"
          className="no-scrollbar order-last -mx-4 w-[calc(100%+2rem)] overflow-x-auto px-4 pb-2 lg:order-none lg:mx-0 lg:w-auto lg:overflow-visible lg:p-0"
        >
          <InvertLensGroup className="flex items-center gap-1">
            {PAGES.map((page) => (
              <Button
                className={cn(
                  NAV_TYPE,
                  "text-muted-foreground hover:text-foreground h-8 flex-none px-3",
                  isCurrent(page.href) && "bg-accent text-accent-foreground"
                )}
                key={page.href}
                nativeButton={false}
                render={
                  <Link
                    aria-current={isCurrent(page.href) ? "page" : undefined}
                    href={page.href}
                  />
                }
                size="sm"
                sound="click"
                variant="ghost"
              >
                {page.label}
              </Button>
            ))}
          </InvertLensGroup>
        </nav>

        <div className="ml-auto flex items-center gap-1">
          <InvertLensGroup className="flex items-center gap-1">
            <ModeSwitcher />
            <Button
              className={NAV_TYPE}
              nativeButton={false}
              render={<a href={CRAFTUI_ORIGIN} />}
              size="sm"
              sound="click"
              variant="ghost"
            >
              craftUI
            </Button>
          </InvertLensGroup>
          <Button
            className={cn(NAV_TYPE, "ml-1")}
            nativeButton={false}
            render={<Link href={`${ROUTES.DOCS}/connect`} />}
            size="sm"
            sound="click"
          >
            Connect
          </Button>
        </div>
      </div>
    </header>
  );
};
