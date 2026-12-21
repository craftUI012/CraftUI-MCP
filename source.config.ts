import { defineConfig, defineDocs } from "fumadocs-mdx/config";
import { rehypePrettyCode } from "rehype-pretty-code";

// Relative: vite.config.ts loads this file before the @/ alias exists.
import { transformers } from "./lib/highlight-code";

// The docs on this site, set up as craftUI's source.config.ts sets up its
// own: the same code highlighting (rehype-pretty-code, GitHub themes,
// craftUI's transformers, which also turn install commands into the
// npm / pnpm / yarn / bun tabs). The processed Markdown is kept for the .md
// copies agents read (src/server/agent-files.ts).
export default defineConfig({
  mdxOptions: {
    rehypePlugins: (plugins) => {
      plugins.shift();
      plugins.push([
        rehypePrettyCode,
        {
          theme: {
            dark: "github-dark",
            light: "github-light-default",
          },
          transformers,
        },
      ]);

      return plugins;
    },
  },
});

export const docs = defineDocs({
  dir: "content/docs",
  docs: {
    postprocess: {
      includeProcessedMarkdown: true,
    },
  },
});
