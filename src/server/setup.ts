import type { CatalogItem, RegistryFile } from "./types";

// Setup notes and problem fixes. Every note comes from what the item's own
// files and metadata show (its imports, its shadcn primitives, its class
// syntax) checked against the user's setup, so nothing is a guess:
// - craftUI items install with the shadcn CLI (a components.json is needed);
// - the site is Tailwind CSS v4 and its shadcn primitives are the Base UI
//   versions (`base-*` styles), so items that use primitives are written
//   against those;
// - a few items import Next.js modules.

export const FRAMEWORKS = [
  "next",
  "vite",
  "tanstack-start",
  "remix",
  "astro",
  "other",
] as const;
export type Framework = (typeof FRAMEWORKS)[number];

export const TAILWIND_VERSIONS = ["3", "4"] as const;
export const SHADCN_BASES = ["radix", "base-ui", "none"] as const;

export interface Setup {
  framework?: Framework;
  shadcnBase?: (typeof SHADCN_BASES)[number];
  tailwind?: (typeof TAILWIND_VERSIONS)[number];
}

const V4_SYNTAX = /\b[a-z-]+-\(--[\w-]+\)|@theme\b|@utility\b|@custom-variant\b/;
const NEXT_IMPORT = /from\s+["'](next\/[\w/-]+)["']/g;

const nextImports = (files: RegistryFile[]) => [
  ...new Set(
    files.flatMap((file) =>
      [...(file.content ?? "").matchAll(NEXT_IMPORT)].map((match) => match[1])
    )
  ),
];

const NEXT_SWAPS: Record<string, string> = {
  "next/font/google":
    "load the font another way (Fontsource, or a <link> to Google Fonts) and set the same CSS variable",
  "next/image": "use a plain <img> with the same width, height and alt",
  "next/link": "use your router's link, or a plain <a>",
  "next/navigation": "use your router's hooks",
};

export const installCommand = (item: CatalogItem, site: string) =>
  `npx shadcn@latest add ${site}/r/${item.name}.json`;

/** Notes for installing this item into this setup, most important first. */
export const setupNotes = (
  item: CatalogItem,
  files: RegistryFile[],
  setup: Setup
): string[] => {
  const notes: string[] = [];
  const usesPrimitives = item.registryDependencies.length > 0;

  if (setup.shadcnBase === "none" || setup.shadcnBase === undefined) {
    notes.push(
      "Installs with the shadcn CLI: the project needs a components.json. Without one, run `npx shadcn@latest init` first."
    );
  }
  if (usesPrimitives && setup.shadcnBase === "radix") {
    notes.push(
      `Uses shadcn primitives (${item.registryDependencies.join(", ")}) written against their Base UI versions (shadcn \`base-*\` styles). In a Radix project the CLI installs the Radix versions, so expect type errors where the item passes Base UI props (e.g. \`render\` instead of \`asChild\`). A project made with a \`base-*\` style avoids this.`
    );
  } else if (usesPrimitives && setup.shadcnBase === undefined) {
    notes.push(
      `Uses shadcn primitives (${item.registryDependencies.join(", ")}) written against their Base UI versions (shadcn \`base-*\` styles, the shadcn CLI's default).`
    );
  }
  const v4 = files.some((file) => V4_SYNTAX.test(file.content ?? ""));
  if (v4 && setup.tailwind === "3") {
    notes.push(
      "Uses Tailwind CSS v4 syntax (e.g. `bg-(--var)` classes) that v3 doesn't understand. Upgrade with `npx @tailwindcss/upgrade`, or rewrite those classes for v3."
    );
  } else if (setup.tailwind === "3") {
    notes.push(
      "craftUI is built and tested with Tailwind CSS v4. This item has no v4-only syntax, but its theme colours expect shadcn's v4 CSS variables."
    );
  }
  const next = nextImports(files);
  if (next.length > 0 && setup.framework && setup.framework !== "next") {
    for (const module of next) {
      notes.push(
        `Imports \`${module}\`, which exists only in Next.js: ${NEXT_SWAPS[module] ?? "replace it with your framework's equivalent"}.`
      );
    }
  }
  if (item.client && setup.framework === "astro") {
    notes.push(
      "It's interactive: render it from a React island with a client directive (e.g. `client:load`)."
    );
  }
  if (item.dependencies.length > 0) {
    notes.push(
      `npm packages it needs (the CLI installs them): ${item.dependencies.join(", ")}.`
    );
  }
  return notes;
};

// report_problem: known causes, matched against the error text. Each fix
// says what to do, in the order an agent should try them.

export const STAGES = ["install", "build", "typecheck", "runtime"] as const;
export type Stage = (typeof STAGES)[number];

interface Fix {
  cause: string;
  fix: string;
  kind: "setup" | "item" | "access";
}

const MODULE_PATTERNS = [
  /Cannot find module ['"]([^'"]+)['"]/,
  /Can't resolve ['"]([^'"]+)['"]/,
  /Failed to resolve import ['"]([^'"]+)['"]/,
  /Could not resolve ['"]([^'"]+)['"]/,
];

const missingModule = (error: string) => {
  for (const pattern of MODULE_PATTERNS) {
    const match = error.match(pattern);
    if (match) {
      return match[1];
    }
  }
  return null;
};

export const diagnose = (
  error: string,
  stage: Stage | undefined,
  item: CatalogItem | undefined,
  setup: Setup
): Fix[] => {
  const fixes: Fix[] = [];
  const module = missingModule(error);

  if (module?.startsWith("@/components/ui/")) {
    const primitive = module.split("/").pop();
    fixes.push({
      cause: `The shadcn primitive \`${primitive}\` isn't in the project.`,
      fix: `Run \`npx shadcn@latest add ${primitive}\`.`,
      kind: "setup",
    });
  } else if (module === "@/lib/utils") {
    fixes.push({
      cause: "shadcn/ui isn't set up (no `cn` helper).",
      fix: "Run `npx shadcn@latest init`, then install the item again.",
      kind: "setup",
    });
  } else if (module?.startsWith("next/")) {
    fixes.push({
      cause: `\`${module}\` exists only in Next.js.`,
      fix: `${NEXT_SWAPS[module] ?? "Replace it with your framework's equivalent"}.`,
      kind: "setup",
    });
  } else if (module) {
    const known = item?.dependencies.find(
      (dependency) =>
        module === dependency || module.startsWith(`${dependency}/`)
    );
    fixes.push({
      cause: `The package \`${known ?? module}\` isn't installed.`,
      fix: `Install it (\`npm install ${known ?? module.split("/").slice(0, module.startsWith("@") ? 2 : 1).join("/")}\`).`,
      kind: "setup",
    });
  }

  if (
    /\basChild\b|Property 'render'|@radix-ui/.test(error) ||
    (setup.shadcnBase === "radix" &&
      (item?.registryDependencies.length ?? 0) > 0 &&
      /not assignable|does not exist on type/.test(error))
  ) {
    fixes.push({
      cause:
        "The project's shadcn primitives are the Radix versions; craftUI items are written against the Base UI versions.",
      fix: "Use a project made with a shadcn `base-*` style, or change the item's `render` props to `asChild` for the Radix versions.",
      kind: "setup",
    });
  }

  if (
    /@theme|@utility|@custom-variant|Unknown at rule|is not a valid utility|class does not exist/i.test(
      error
    ) ||
    (setup.tailwind === "3" && /tailwind/i.test(error))
  ) {
    fixes.push({
      cause: "Tailwind CSS v3 doesn't understand the item's v4 syntax.",
      fix: "Upgrade with `npx @tailwindcss/upgrade`, or rewrite those classes for v3.",
      kind: "setup",
    });
  }

  if (/components\.json/i.test(error)) {
    fixes.push({
      cause: "shadcn/ui isn't set up in this folder.",
      fix: "Run `npx shadcn@latest init` in the project root, then install the item again.",
      kind: "setup",
    });
  }

  if (/\b401\b|Unauthori[sz]ed|\b403\b/.test(error) && stage !== "runtime") {
    fixes.push({
      cause: item?.paid
        ? "This is a paid item: the install needs a craftUI plan or a purchase of it."
        : "The registry refused the request.",
      fix: item?.paid
        ? "Call get_item for the plans, or sign in to craftUI to get a personal install command from the item's docs page."
        : "Check the install URL (`https://www.craftui.space/r/<name>.json`) and try again.",
      kind: "access",
    });
  }

  if (
    /(window|document|localStorage|navigator) is not defined|useLayoutEffect does nothing on the server/.test(
      error
    )
  ) {
    fixes.push({
      cause: "The item runs browser code and is being rendered on the server.",
      fix:
        setup.framework === "next"
          ? 'Keep the file\'s "use client" line, and render it from a client component.'
          : "Render it only in the browser (a client-only wrapper, or your framework's client directive).",
      kind: "setup",
    });
  }

  if (/Hydration|did not match|hydrat/i.test(error)) {
    fixes.push({
      cause: "The server and browser rendered different markup.",
      fix: "Check for values that differ between the two (time, random numbers, window size) in the props you pass; render those only after mount.",
      kind: "setup",
    });
  }

  if (/blocking-prerender|current time|Date\.now\(\)/i.test(error)) {
    fixes.push({
      cause:
        "Something reads the current time while rendering, which Next.js prerendering refuses.",
      fix: "Read the time in an effect or event handler instead. If it's inside the craftUI item, this is an item bug: it has been reported.",
      kind: "item",
    });
  }

  return fixes;
};
