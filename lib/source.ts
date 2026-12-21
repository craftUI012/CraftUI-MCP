import { loader } from "fumadocs-core/source";
import type { InferPageType } from "fumadocs-core/source";

import { docs } from "@/.source/server";

// The docs pages, read the same way craftUI's lib/source.ts reads its own.
export const source = loader({
  baseUrl: "/docs",
  source: docs.toFumadocsSource(),
});

export type DocsPage = InferPageType<typeof source>;

/** A docs page as Markdown, in craftUI's shape: title, description, body. */
export const getLLMText = async (page: DocsPage) => {
  const body = await page.data.getText("processed");
  return `# ${page.data.title}

${[page.data.description, body].filter(Boolean).join("\n\n")}`;
};
