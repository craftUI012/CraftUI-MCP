import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";

import browserCollections from "@/.source/browser";
import { DocsArticle } from "@/components/docs-article";
import type { DocsArticleData, DocsNavTarget } from "@/components/docs-article";
import { SiteHeader } from "@/components/site-header";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ROUTES } from "@/constants/routes";
import { mdxComponents } from "@/mdx-components";
import { createPageHead } from "@/seo/head";
import { BreadcrumbJsonLd } from "@/seo/json-ld";

// The docs pages (content/docs). The page is found on the server, with its
// neighbours for prev/next; its compiled MDX is loaded on both sides and
// rendered with craftUI's MDX components, inside craftUI's article markup.

interface DocsPageData extends DocsArticleData {
  path: string;
}

const loadPage = createServerFn({ method: "GET" })
  .validator((slugs: string[]) => slugs)
  .handler(async ({ data: slugs }): Promise<DocsPageData> => {
    const { source } = await import("@/lib/source");
    const { findNeighbour } = await import("fumadocs-core/page-tree");
    const page = source.getPage(slugs);
    if (!page) {
      throw notFound();
    }
    const neighbours = findNeighbour(source.pageTree, page.url);
    const target = (node: typeof neighbours.next): DocsNavTarget | null =>
      node ? { name: String(node.name), url: node.url } : null;
    return {
      description: page.data.description ?? "",
      next: target(neighbours.next),
      path: page.path,
      previous: target(neighbours.previous),
      title: page.data.title,
      url: page.url,
    };
  });

const clientLoader = browserCollections.docs.createClientLoader({
  component: ({ default: Mdx }) => <Mdx components={mdxComponents} />,
  id: "docs",
});

const DocsPage = () => {
  const data: DocsPageData = Route.useLoaderData();
  const content = clientLoader.useContent(data.path);
  return (
    <TooltipProvider>
      <div className="bg-background min-h-svh">
        <SiteHeader />
        {/* In the body, as craftUI's docs pages render it. */}
        <BreadcrumbJsonLd
          items={[
            { name: "Docs", path: ROUTES.DOCS },
            ...(data.url === ROUTES.DOCS
              ? []
              : [{ name: data.title, path: data.url }]),
          ]}
        />
        <main>
          <DocsArticle data={data}>{content}</DocsArticle>
        </main>
      </div>
    </TooltipProvider>
  );
};

export const Route = createFileRoute("/docs/$")({
  component: DocsPage,
  head: ({ loaderData }) => {
    // TanStack infers this as `never` here (the loader's type depends on
    // Route itself); it's the loader's DocsPageData.
    const page = loaderData as DocsPageData | undefined;
    if (!page) {
      return {};
    }
    return createPageHead({
      description: page.description,
      markdown: true,
      ogType: "article",
      path: page.url,
      title: page.title,
    });
  },
  loader: async ({ params }): Promise<DocsPageData> => {
    const slugs = params._splat?.split("/").filter(Boolean) ?? [];
    const data = await loadPage({ data: slugs });
    await clientLoader.preload(data.path);
    return data;
  },
});
