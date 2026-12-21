import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";

import browserCollections from "@/.source/browser";
import { TYPE } from "@/constants/typography";
import { cn } from "@/lib/utils";

// Phase 0 check that fumadocs works on TanStack Start: the page is found on
// the server, then its compiled MDX is loaded and rendered on both sides.

interface DocsPageData {
  description: string;
  path: string;
  title: string;
}

const loadPage = createServerFn({ method: "GET" })
  .validator((slugs: string[]) => slugs)
  .handler(async ({ data: slugs }): Promise<DocsPageData> => {
    const { source } = await import("@/lib/source");
    const page = source.getPage(slugs);
    if (!page) {
      throw notFound();
    }
    return {
      description: page.data.description ?? "",
      path: page.path,
      title: page.data.title,
    };
  });

const clientLoader = browserCollections.docs.createClientLoader({
  component: ({ default: Mdx }) => <Mdx />,
  id: "docs",
});

export const Route = createFileRoute("/docs/$")({
  component: DocsPage,
  head: ({ loaderData }) => {
    // TanStack infers this as `never` here (the loader's type depends on
    // Route itself); it's the loader's DocsPageData.
    const page = loaderData as DocsPageData | undefined;
    return { meta: page ? [{ title: `${page.title} | craftUI MCP` }] : [] };
  },
  loader: async ({ params }): Promise<DocsPageData> => {
    const slugs = params._splat?.split("/").filter(Boolean) ?? [];
    const data = await loadPage({ data: slugs });
    await clientLoader.preload(data.path);
    return data;
  },
});

function DocsPage() {
  const data: DocsPageData = Route.useLoaderData();
  const content = clientLoader.useContent(data.path);
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-6 py-24">
      <h1 className={cn(TYPE.headingSection, "font-medium")}>{data.title}</h1>
      <p className="text-muted-foreground">{data.description}</p>
      <article className="flex flex-col gap-3 [&_ul]:list-disc [&_ul]:pl-5">
        {content}
      </article>
    </main>
  );
}
