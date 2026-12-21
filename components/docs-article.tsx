import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";

import { DocsCopyPage } from "@/components/docs-copy-page";
import { DocsNavLink } from "@/components/docs-nav-link";
import { DocsShareMenu } from "@/components/docs-share-menu";
import { TYPE } from "@/constants/typography";
import { absoluteUrl, cn } from "@/lib/utils";

// A docs page, in the markup and classes of craftUI's
// components/docs-article.tsx: title with Copy Page, share and prev/next
// beside it, the description, the MDX content, then the prev/next bar.
// craftUI's reads the page from its source; here the route's loader passes
// the same fields (fumadocs' source lives on the server).

export interface DocsNavTarget {
  name: string;
  url: string;
}

export interface DocsArticleData {
  description: string;
  next: DocsNavTarget | null;
  previous: DocsNavTarget | null;
  title: string;
  url: string;
}

const DocsHeaderActions = ({ next, previous, title, url }: DocsArticleData) => (
  <div className="docs-nav flex items-center gap-2">
    <div className="hidden sm:block">
      <DocsCopyPage
        markdownUrl={absoluteUrl(`${url}.md`)}
        url={absoluteUrl(url)}
      />
    </div>
    <div className="ml-auto flex gap-2">
      <DocsShareMenu title={title} url={absoluteUrl(url)} />
      {previous && (
        <DocsNavLink
          className="extend-touch-target size-8 md:size-7"
          href={previous.url}
          tooltip={{ icon: <ArrowLeftIcon />, title: "Previous Page" }}
          transitionTypes={["nav-back"]}
        >
          <span className="sr-only">Previous</span>
        </DocsNavLink>
      )}
      {next && (
        <DocsNavLink
          className="extend-touch-target size-8 md:size-7"
          href={next.url}
          tooltip={{ icon: <ArrowRightIcon />, title: "Next Page" }}
          transitionTypes={["nav-forward"]}
        >
          <span className="sr-only">Next</span>
        </DocsNavLink>
      )}
    </div>
  </div>
);

export const DocsArticle = ({
  children,
  data,
}: {
  children: React.ReactNode;
  data: DocsArticleData;
}) => (
  <div
    className={cn("flex items-stretch xl:w-full", TYPE.cardBody)}
    data-slot="docs"
  >
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="h-(--top-spacing) shrink-0" />
      <div className="container flex w-full min-w-0 flex-1 flex-col gap-10 py-6 text-neutral-800 lg:gap-12 lg:py-8 dark:text-neutral-300">
        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h1 className={cn("scroll-m-20", TYPE.headingDisplay)}>
                {data.title}
              </h1>
              <DocsHeaderActions {...data} />
            </div>
            {data.description && (
              <p
                className={cn(
                  "text-muted-foreground max-w-2xl text-pretty",
                  TYPE.pageLead
                )}
              >
                {data.description}
              </p>
            )}
          </div>
        </div>
        <div className="w-full flex-1 *:data-[slot=alert]:first:mt-0">
          {children}
        </div>
      </div>
      <div className="container hidden h-16 w-full items-center gap-2 sm:flex">
        {data.previous && (
          <DocsNavLink
            href={data.previous.url}
            size="sm"
            transitionTypes={["nav-back"]}
          >
            {data.previous.name}
          </DocsNavLink>
        )}
        {data.next && (
          <DocsNavLink
            className="ml-auto"
            href={data.next.url}
            size="sm"
            transitionTypes={["nav-forward"]}
          >
            {data.next.name}
          </DocsNavLink>
        )}
      </div>
    </div>
  </div>
);
