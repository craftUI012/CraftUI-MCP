import { cloudflare } from "@cloudflare/vite-plugin";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import mdx from "fumadocs-mdx/vite";
import { defineConfig } from "vite";

import * as mdxConfig from "./source.config";

// Packages the server render uses, prepared before the first request. Without
// this, Vite finds them during a request, reloads, and that request renders
// with two copies of React ("Cannot read properties of null (reading
// 'useMemo')"). Dev only; the build is unaffected.
const SERVER_DEPS = [
  "@base-ui/react/merge-props",
  "@base-ui/react/separator",
  "@base-ui/react/tabs",
  "@base-ui/react/tooltip",
  "@base-ui/react/use-render",
  "@hugeicons/core-free-icons",
  "@hugeicons/react",
  "@web-kits/audio/react",
  "class-variance-authority",
  "clsx",
  "fumadocs-core/source",
  "fumadocs-mdx/runtime/browser",
  "fumadocs-mdx/runtime/server",
  "jotai",
  "lucide-react",
  "next-themes",
  "react-hotkeys-hook",
  "sonner",
  "tailwind-merge",
  "web-haptics",
];

// The CSS build target vinext (craftUI's framework) sets by default
// (vinext/dist/plugins/css-target.js). Same target, same minified CSS: e.g.
// Safari 15 has no oklch(), so colours come out as lab() on both sites.
const CSS_TARGET = ["chrome111", "edge111", "firefox114", "safari15"];

const shim = (file: string) => `${import.meta.dirname}/shims/${file}`;

// The craftUI Worker the CRAFTUI service binding reaches (wrangler.jsonc).
// Online it's "craftui"; craftUI's own config names every non-live run
// "craftui-vinext-test", so that's who answers on this machine
// (`pnpm dev:vinext` in craftUI-Pro). CRAFTUI_WORKER overrides both.
const craftuiWorker = (mode: string) =>
  process.env.CRAFTUI_WORKER ??
  (mode === "production" ? "craftui" : "craftui-vinext-test");

export default defineConfig(({ mode }) => ({
  build: { cssTarget: CSS_TARGET },
  plugins: [
    // Tailwind runs through PostCSS (postcss.config.mjs, copied from craftUI),
    // exactly as on craftUI, so the CSS comes out the same.
    // The docs (content/docs), compiled into .source/ the way craftUI does.
    mdx(mdxConfig),
    cloudflare({
      // Changed in place: a returned `services` list is merged with the
      // original one, and the original entry would still win.
      config: (worker) => {
        for (const service of worker.services ?? []) {
          if (service.binding === "CRAFTUI") {
            service.service = craftuiWorker(mode);
          }
        }
      },
      viteEnvironment: { name: "ssr" },
    }),
    tanstackStart(),
    viteReact(),
  ],
  environments: {
    client: {
      build: { cssTarget: CSS_TARGET },
      optimizeDeps: { include: SERVER_DEPS },
    },
    ssr: {
      build: { cssTarget: CSS_TARGET },
      // mongodb is CommonJS with a require("punycode/") deep inside; left
      // to load on its own in dev, workerd has no require and it fails.
      // Pre-bundled, its requires are resolved at bundle time.
      optimizeDeps: { include: [...SERVER_DEPS, "mongodb"] },
    },
  },
  resolve: {
    // craftUI files copied by brand:sync import Next.js modules; these stand
    // in for them (shims/). Exact matches only.
    alias: [
      { find: /^next\/link$/, replacement: shim("next-link.tsx") },
      { find: /^next\/navigation$/, replacement: shim("next-navigation.ts") },
      { find: /^next\/image$/, replacement: shim("next-image.tsx") },
      { find: /^next\/font\/google$/, replacement: shim("next-font-google.ts") },
      // mongodb → whatwg-url → tr46 asks for the punycode package as
      // "punycode/" (trailing slash: the npm package, not Node's built-in).
      // The dev bundler takes both spellings for the built-in and leaves a
      // require() that workerd can't run, so point at the file itself.
      {
        find: /^punycode\/$/,
        replacement: `${import.meta.dirname}/node_modules/punycode/punycode.es6.js`,
      },
    ],
    tsconfigPaths: true,
  },
}));
