import { defineConfig, defineDocs } from "fumadocs-mdx/config";

// The docs on this site, the same way craftUI defines its own
// (craftUI-Pro/source.config.ts). Phase 4 adds craftUI's code highlighting
// and front-matter fields.
export const docs = defineDocs({ dir: "content/docs" });

export default defineConfig();
