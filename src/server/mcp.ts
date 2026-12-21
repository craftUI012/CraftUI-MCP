import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import { CRAFTUI_ORIGIN } from "@/constants/site";

import { closestItems, findItem, getCatalog } from "./catalog";
import { CraftuiUnavailable, fetchAccess, fetchItem } from "./craftui";
import { tweakGuide } from "./design-notes";
import type { Caller, ToolEvent } from "./events";
import { record } from "./events";
import { buyUrl, OPEN_URL, pitch, plansLine, PRO_URL } from "./pitch";
import type { FilterName } from "./search";
import { allowedValues, search } from "./search";
import type { BuyerProps } from "./signin";
import type { Setup } from "./setup";
import {
  diagnose,
  FRAMEWORKS,
  installCommand,
  SHADCN_BASES,
  setupNotes,
  STAGES,
  TAILWIND_VERSIONS,
} from "./setup";
import type { Catalog, CatalogItem, RegistryFile } from "./types";

// The craftUI MCP server: one per request (stateless Streamable HTTP, see
// src/routes/mcp.ts). Every tool is read-only, answers in plain Markdown an
// agent can quote, says how it read the request, names the next tool, and
// records one event after answering (events.ts).

const INSTRUCTIONS = `craftUI (${CRAFTUI_ORIGIN}) is a shadcn/ui registry of React + Tailwind CSS landing page sections, product blocks (settings, sidebars, dashboards, AI chat), micro-interactions, isometric illustrations and animated backgrounds. This server finds the right item for what the user is building and hands over its code and design notes.

Workflow:
1. search_items with the user's need in plain words (and filters from list_filters when they help). Show the user a few matches with their live preview links.
2. get_item for the one they pick. Pass the setup fields (framework, tailwind, shadcnBase) read from their package.json and components.json, and their goal: the answer includes setup notes for their project.
3. Install it with the command get_item gives, then adapt it with get_tweak_guide before changing its design: it returns the values and rules the item's design depends on.
4. If an install, build, typecheck or runtime error comes up, call report_problem with the error text.

Free items come with everything. Paid items need a craftUI plan: get_item explains what a plan unlocks, and get_pricing lists the plans.`;

const OPEN_NOTE = `\n\nThis is the open address (${OPEN_URL}), with no sign-in, so paid items show what a plan unlocks instead of their code. Buyers connect craftUI-Pro instead, ${PRO_URL}: the editor asks them to sign in to craftUI once, and paid items their plan covers then come with their code.`;

const PRO_NOTE = `\n\nThis is craftUI-Pro (${PRO_URL}) and the user is signed in to craftUI: get_item returns the code of every paid item their plan covers, and my_access shows their plan.`;

// --- Input fields shared by several tools ---------------------------------

const setupFields = {
  framework: z
    .enum(FRAMEWORKS)
    .optional()
    .describe("The user's framework, from their package.json."),
  goal: z
    .string()
    .max(300)
    .optional()
    .describe(
      'What the user is building, in a few words, e.g. "pricing page for a B2B SaaS".'
    ),
  shadcnBase: z
    .enum(SHADCN_BASES)
    .optional()
    .describe(
      "The primitives their shadcn/ui uses: base-ui for `base-*` styles in components.json, radix for the others, none without shadcn/ui."
    ),
  tailwind: z
    .enum(TAILWIND_VERSIONS)
    .optional()
    .describe("Their Tailwind CSS major version, from package.json."),
};

const itemField = z
  .string()
  .min(1)
  .max(120)
  .describe(
    'The item\'s name from search_items (e.g. "feedback-switch"), or its product code.'
  );

// --- Answers -----------------------------------------------------------------

const text = (body: string, structuredContent?: Record<string, unknown>) =>
  ({
    content: [{ text: body, type: "text" }],
    ...(structuredContent ? { structuredContent } : {}),
  }) satisfies CallToolResult;

const failure = (body: string) =>
  ({
    content: [{ text: body, type: "text" }],
    isError: true,
  }) satisfies CallToolResult;

const SITE_DOWN =
  "craftUI's site didn't answer in time. Try again in a moment: this isn't a problem with the request or with sign-in.";

const unknownItem = (catalog: Catalog, query: string) => {
  const closest = closestItems(catalog, query);
  return failure(
    [
      `No craftUI item is called "${query}".`,
      "",
      "Closest names:",
      ...closest.map((item) => `- \`${item.name}\`: ${item.title}`),
      "",
      "Use one of these names, or search_items to look for it.",
    ].join("\n")
  );
};

const itemLine = (item: CatalogItem) =>
  [
    `- **${item.title}** (\`${item.name}\`) · ${item.paid ? "paid" : "free"} · ${item.library}`,
    `  ${item.description}`,
    item.useCases.length > 0
      ? `  Good for: ${item.useCases.slice(0, 3).join("; ")}`
      : null,
    `  Preview: ${item.docsUrl}${item.previewImage ? ` · Screenshot: ${item.previewImage}` : ""}`,
  ]
    .filter(Boolean)
    .join("\n");

const summary = (item: CatalogItem) => ({
  categories: item.categories.map((category) => category.label),
  description: item.description,
  docsUrl: item.docsUrl,
  library: item.library,
  name: item.name,
  paid: item.paid,
  previewImage: item.previewImage,
  title: item.title,
  useCases: item.useCases,
});

const summarySchema = z.object({
  categories: z.array(z.string()),
  description: z.string(),
  docsUrl: z.string(),
  library: z.string(),
  name: z.string(),
  paid: z.boolean(),
  previewImage: z.string().nullable(),
  title: z.string(),
  useCases: z.array(z.string()),
});

const fence = (file: RegistryFile) => {
  const extension = file.path.split(".").pop() ?? "";
  const language =
    { css: "css", json: "json", md: "markdown", ts: "ts", tsx: "tsx" }[
      extension
    ] ?? "";
  return `### \`${file.target ?? file.path}\`\n\n\`\`\`${language}\n${file.content ?? ""}\n\`\`\``;
};

const isDesignNotes = (file: RegistryFile) => file.path.endsWith("/DESIGN.md");

const setupOf = (input: Setup) => ({
  framework: input.framework,
  shadcnBase: input.shadcnBase,
  tailwind: input.tailwind,
});

// --- The server --------------------------------------------------------------

export const buildServer = (caller: Caller, buyer: BuyerProps | null) => {
  const server = new McpServer(
    {
      name: buyer ? "craftui-pro" : "craftui",
      title: buyer ? "craftUI-Pro" : "craftUI",
      version: "0.1.0",
      websiteUrl: CRAFTUI_ORIGIN,
    },
    { instructions: INSTRUCTIONS + (buyer ? PRO_NOTE : OPEN_NOTE) }
  );

  // Runs a tool, then records its event; a site outage becomes one clear
  // message instead of an exception.
  const run = async (
    tool: string,
    base: Partial<ToolEvent>,
    answer: () => Promise<{ event?: Partial<ToolEvent>; result: CallToolResult }>
  ): Promise<CallToolResult> => {
    const started = Date.now();
    try {
      const { event, result } = await answer();
      record(caller, tool, Date.now() - started, {
        ...base,
        ...event,
        ok: !result.isError,
      });
      return result;
    } catch (error) {
      const unavailable = error instanceof CraftuiUnavailable;
      if (!unavailable) {
        console.error(`[mcp] ${tool} failed`, error);
      }
      record(caller, tool, Date.now() - started, {
        ...base,
        errorKind: unavailable ? "site_unavailable" : "server_error",
        ok: false,
      });
      return failure(
        unavailable
          ? SITE_DOWN
          : "Something went wrong on the craftUI MCP server. Try again; if it keeps happening, the error has been logged."
      );
    }
  };

  const checkFilter = (
    catalog: Catalog,
    filter: FilterName,
    value: string | undefined
  ) => {
    if (!value) {
      return null;
    }
    const allowed = allowedValues(catalog, filter);
    return allowed.includes(value)
      ? null
      : `Unknown ${filter} "${value}". Allowed: ${allowed.join(", ")}. list_filters shows each with its label and item count.`;
  };

  // search_items ---------------------------------------------------------------
  server.registerTool(
    "search_items",
    {
      annotations: { openWorldHint: false, readOnlyHint: true },
      description:
        "Search craftUI's sections, blocks, interactions, isometric illustrations and animated backgrounds by what the user needs, in plain words (e.g. \"pricing table with monthly/yearly toggle\", \"settings page sidebar\"). Filters narrow the search; list_filters gives their values. Returns matches with a description, use cases, free/paid and a live preview link.",
      inputSchema: {
        category: z
          .string()
          .optional()
          .describe(
            "A category slug from list_filters; a parent category includes its children."
          ),
        goal: setupFields.goal,
        library: z
          .string()
          .optional()
          .describe(
            "sections, blocks, interactions, isometrics, backgrounds… (list_filters)."
          ),
        page: z.number().int().min(1).optional().describe("Page, from 1."),
        pageSize: z
          .number()
          .int()
          .min(1)
          .max(25)
          .optional()
          .describe("Results per page, 10 by default."),
        price: z
          .enum(["any", "free", "paid"])
          .optional()
          .describe("Only free or only paid items. Default: any."),
        query: z
          .string()
          .max(300)
          .optional()
          .describe("What the user needs, in plain words."),
        style: z.string().optional().describe("A style slug from list_filters."),
        type: z.string().optional().describe("A type slug from list_filters."),
      },
      outputSchema: {
        alone: z.record(z.string(), z.number()).nullable(),
        page: z.number(),
        pages: z.number(),
        results: z.array(summarySchema),
        total: z.number(),
      },
      title: "Search craftUI items",
    },
    (input) =>
      run(
        "search_items",
        {
          filters: {
            category: input.category,
            library: input.library,
            price: input.price,
            style: input.style,
            type: input.type,
          },
          goal: input.goal,
          query: input.query,
        },
        async () => {
          const catalog = await getCatalog();
          const problem = (["library", "category", "type", "style"] as const)
            .map((filter) => checkFilter(catalog, filter, input[filter]))
            .find(Boolean);
          if (problem) {
            return {
              event: { errorKind: "bad_filter" },
              result: failure(problem),
            };
          }
          const found = search(catalog, input);
          const read = [
            found.queryWords.length > 0
              ? `words: ${found.queryWords.join(", ")}`
              : "no words",
            ...(["library", "category", "type", "style"] as const)
              .filter((filter) => input[filter])
              .map((filter) => `${filter}: ${input[filter]}`),
            input.price && input.price !== "any" ? `price: ${input.price}` : null,
          ]
            .filter(Boolean)
            .join(" · ");

          let body: string;
          if (found.total === 0) {
            const alone = Object.entries(found.alone ?? {})
              .map(([part, count]) => `- ${part} alone: ${count} items`)
              .join("\n");
            body = [
              `Nothing matches (${read}).`,
              "",
              alone ? `Each part on its own:\n${alone}\n` : "",
              "Drop the part with 0, use broader words, or call list_filters to see what exists.",
            ].join("\n");
          } else {
            body = [
              `${found.total} match${found.total === 1 ? "" : "es"} (${read}). Page ${found.page} of ${found.pages}.`,
              "",
              ...found.results.map(itemLine),
              "",
              "Next: get_item with a name for its code and setup notes. Show the user the preview links so they can try each one live.",
            ].join("\n");
          }
          return {
            event: {
              itemsReturned: found.results.map((item) => item.name),
              resultCount: found.total,
            },
            result: text(body, {
              alone: found.alone,
              page: found.page,
              pages: found.pages,
              results: found.results.map(summary),
              total: found.total,
            }),
          };
        }
      )
  );

  // list_filters ---------------------------------------------------------------
  const filterSchema = z.array(
    z.object({ items: z.number(), label: z.string(), slug: z.string() })
  );
  server.registerTool(
    "list_filters",
    {
      annotations: { openWorldHint: false, readOnlyHint: true },
      description:
        "Every value search_items accepts as a filter: libraries, categories, types and styles, each with its label and how many items it has.",
      inputSchema: {},
      outputSchema: {
        categories: filterSchema,
        libraries: filterSchema,
        styles: filterSchema,
        types: filterSchema,
      },
      title: "List search filters",
    },
    () =>
      run("list_filters", {}, async () => {
        const { filters, items } = await getCatalog();
        const free = items.filter((item) => !item.paid).length;
        const list = (values: { items: number; label: string; slug: string }[]) =>
          [...values]
            .sort((a, b) => b.items - a.items)
            .map((value) => `- \`${value.slug}\`: ${value.label} (${value.items})`)
            .join("\n");
        const strip = (values: { items: number; label: string; slug: string }[]) =>
          values.map(({ items: count, label, slug }) => ({
            items: count,
            label,
            slug,
          }));
        return {
          result: text(
            [
              `${items.length} items, ${free} free.`,
              "",
              "## library",
              list(filters.libraries),
              "",
              "## category (a parent includes its children)",
              list(filters.categories),
              "",
              "## type",
              list(filters.types),
              "",
              "## style",
              list(filters.styles),
              "",
              "## price",
              "- `free`, `paid`, `any`",
            ].join("\n"),
            {
              categories: strip(filters.categories),
              libraries: strip(filters.libraries),
              styles: strip(filters.styles),
              types: strip(filters.types),
            }
          ),
        };
      })
  );

  // get_item -------------------------------------------------------------------
  server.registerTool(
    "get_item",
    {
      annotations: { openWorldHint: false, readOnlyHint: true },
      description:
        "One craftUI item: for a free item (or a paid one the signed-in user owns), its install command, every file, its DESIGN.md design notes, props, dependencies and setup notes for the user's project. For a paid item without access: what it is, where to try it free, what a plan unlocks, prices and free alternatives. Pass the setup fields so the notes fit the project.",
      inputSchema: { item: itemField, ...setupFields },
      title: "Get a craftUI item",
    },
    (input) =>
      run(
        "get_item",
        { goal: input.goal, item: input.item, ...setupOf(input) },
        async () => {
          const catalog = await getCatalog();
          const item = findItem(catalog, input.item);
          if (!item) {
            return {
              event: { errorKind: "unknown_item" },
              result: unknownItem(catalog, input.item),
            };
          }
          const answer = await fetchItem(item.name, buyer?.userId);
          if (!answer) {
            return {
              event: { errorKind: "unknown_item" },
              result: unknownItem(catalog, input.item),
            };
          }
          if (answer.access === "locked") {
            const { alternatives, text: body } = pitch(
              catalog,
              answer.item,
              answer.reason
            );
            return {
              event: {
                alternatives: alternatives.map((alternative) => alternative.name),
                gated: true,
                item: item.name,
                paid: true,
              },
              result: text(body),
            };
          }

          const files = answer.registryItem.files ?? [];
          const code = files.filter((file) => !isDesignNotes(file));
          const notes = files.find(isDesignNotes);
          const setupLines = setupNotes(item, files, setupOf(input));
          const component = item.component ?? "Component";
          const sections = [
            `# ${item.title} (\`${item.name}\`, ${item.paid ? "paid, unlocked by the user's plan" : "free"})`,
            "",
            item.description,
            "",
            `Live preview: ${item.docsUrl}`,
            item.useCases.length > 0
              ? `Good for: ${item.useCases.join("; ")}`
              : "",
            "",
            "## Install",
            "",
            "```bash",
            installCommand(item, catalog.site),
            "```",
            item.paid
              ? "\nPaid item: the install command needs the user's personal token (on the item's docs page while signed in to craftUI). Simpler: write the files below into the project directly, then install the npm packages and shadcn primitives it lists."
              : "",
          ];
          if (setupLines.length > 0) {
            sections.push(
              "",
              "## Setup notes for this project",
              "",
              ...setupLines.map((note) => `- ${note}`)
            );
          }
          if (item.import) {
            sections.push(
              "",
              "## Usage",
              "",
              "```tsx",
              `import ${component} from "${item.import}";`,
              "",
              `<${component} />`,
              "```",
              "",
              "With no props it renders demo content; pass the user's content through its props."
            );
          }
          if (item.props.length > 0) {
            sections.push(
              "",
              "## Props",
              "",
              ...item.props.map(
                (prop) =>
                  `- \`${prop.name}${prop.optional ? "?" : ""}: ${prop.type}\`${prop.default ? ` = \`${prop.default}\`` : ""}: ${prop.description}`
              )
            );
          }
          sections.push("", "## Files", "", ...code.map(fence));
          if (notes?.content) {
            sections.push(
              "",
              "## DESIGN.md (design notes: read before changing the look or motion)",
              "",
              notes.content
            );
          }
          sections.push(
            "",
            "Next: to change its look or behaviour, call get_tweak_guide with the change. On an install or build error, call report_problem."
          );
          return {
            event: { gated: false, item: item.name, paid: item.paid },
            result: text(sections.join("\n")),
          };
        }
      )
  );

  // get_tweak_guide ------------------------------------------------------------
  server.registerTool(
    "get_tweak_guide",
    {
      annotations: { openWorldHint: false, readOnlyHint: true },
      description:
        'How to make one change to a craftUI item without breaking its design: the parts of its DESIGN.md that matter for the change (which values to touch, the rules to keep, motion and accessibility notes). E.g. change: "make it a vertical list with dark mode".',
      inputSchema: {
        change: z
          .string()
          .min(2)
          .max(300)
          .describe("The change the user wants, in plain words."),
        item: itemField,
        ...setupFields,
      },
      title: "Get a tweak guide",
    },
    (input) =>
      run(
        "get_tweak_guide",
        {
          change: input.change,
          goal: input.goal,
          item: input.item,
          ...setupOf(input),
        },
        async () => {
          const catalog = await getCatalog();
          const item = findItem(catalog, input.item);
          if (!item) {
            return {
              event: { errorKind: "unknown_item" },
              result: unknownItem(catalog, input.item),
            };
          }
          const answer = await fetchItem(item.name, buyer?.userId);
          if (!answer) {
            return {
              event: { errorKind: "unknown_item" },
              result: unknownItem(catalog, input.item),
            };
          }
          if (answer.access === "locked") {
            const { alternatives, text: body } = pitch(
              catalog,
              answer.item,
              answer.reason
            );
            return {
              event: {
                alternatives: alternatives.map((alternative) => alternative.name),
                gated: true,
                item: item.name,
                paid: true,
              },
              result: text(
                `The tweak guide comes from the item's design notes, which come with access to the item.\n\n${body}`
              ),
            };
          }
          const notes = (answer.registryItem.files ?? []).find(isDesignNotes);
          if (!notes?.content) {
            return {
              event: { errorKind: "no_design_notes", item: item.name },
              result: text(
                `${item.title} has no design notes yet. Change it with care: keep its props API, and check the live preview (${item.docsUrl}) before and after.`
              ),
            };
          }
          const guide = tweakGuide(notes.content, input.change);
          const body = [
            `# Changing ${item.title}: "${input.change}"`,
            "",
            guide.relevant.length > 0
              ? `The design notes' sections that matter for this change, most relevant first. Change the values they name; keep the rules.`
              : `No section of the design notes talks about this change directly. Keep the rules below, and read the full notes (get_item) before changing anything they cover.`,
            ...guide.relevant.flatMap((section) => [
              "",
              `## ${section.heading}`,
              "",
              section.body,
            ]),
            ...(guide.rules.length > 0
              ? [
                  "",
                  "---",
                  "",
                  "# Rules the change must keep",
                  ...guide.rules.flatMap((section) => [
                    "",
                    `## ${section.heading}`,
                    "",
                    section.body,
                  ]),
                ]
              : []),
            "",
            `Other sections in its DESIGN.md: ${guide.allHeadings.join(", ")}.`,
            "Next: make the change, then compare with the live preview at " +
              `${item.docsUrl}. On an error, call report_problem.`,
          ].join("\n");
          return {
            event: { gated: false, item: item.name, paid: item.paid },
            result: text(body),
          };
        }
      )
  );

  // report_problem -------------------------------------------------------------
  server.registerTool(
    "report_problem",
    {
      annotations: { openWorldHint: false, readOnlyHint: false },
      description:
        "Report an error with a craftUI item (install, build, typecheck or runtime) and get the known fixes for it and the user's setup. The report also reaches the craftUI team, so recurring problems get fixed. Send the error text, not the user's code.",
      inputSchema: {
        error: z
          .string()
          .min(3)
          .max(2000)
          .describe("The error message (first lines are enough)."),
        item: itemField.optional(),
        stage: z
          .enum(STAGES)
          .optional()
          .describe("When it happened."),
        ...setupFields,
      },
      title: "Report a problem",
    },
    (input) =>
      run(
        "report_problem",
        {
          error: input.error,
          goal: input.goal,
          item: input.item,
          stage: input.stage,
          ...setupOf(input),
        },
        async () => {
          const catalog = await getCatalog();
          const item = input.item ? findItem(catalog, input.item) : undefined;
          const fixes = diagnose(
            input.error,
            input.stage,
            item,
            setupOf(input)
          );
          const body =
            fixes.length > 0
              ? [
                  `Likely cause${fixes.length > 1 ? "s, most likely first" : ""}:`,
                  "",
                  ...fixes.map(
                    (fix, index) => `${index + 1}. ${fix.cause}\n   Fix: ${fix.fix}`
                  ),
                  "",
                  "Reported to craftUI.",
                ]
              : [
                  "No known fix matches this error yet. It has been reported to craftUI.",
                  "",
                  "General checks, in order:",
                  "1. shadcn/ui is set up (components.json and `@/lib/utils` exist).",
                  "2. The item's npm dependencies are installed" +
                    (item && item.dependencies.length > 0
                      ? ` (${item.dependencies.join(", ")}).`
                      : "."),
                  "3. Its shadcn primitives are the Base UI versions (a `base-*` style in components.json)" +
                    (item && item.registryDependencies.length > 0
                      ? `: ${item.registryDependencies.join(", ")}.`
                      : "."),
                  "4. Tailwind CSS is v4.",
                  item ? `\nCompare with the live preview: ${item.docsUrl}` : "",
                ];
          return {
            event: {
              fixes: fixes.map((fix) => fix.kind),
              item: item?.name ?? input.item,
              paid: item?.paid,
            },
            result: text(body.join("\n")),
          };
        }
      )
  );

  // get_pricing ----------------------------------------------------------------
  server.registerTool(
    "get_pricing",
    {
      annotations: { openWorldHint: false, readOnlyHint: true },
      description:
        "craftUI's plans: what each costs and unlocks, the current launch offer if one is running, and the link to buy.",
      inputSchema: {},
      outputSchema: {
        buyUrl: z.string(),
        launch: z.string().nullable(),
        plans: z.array(
          z.object({
            name: z.string(),
            price: z.string(),
            tagline: z.string(),
          })
        ),
        summary: z.string(),
      },
      title: "Get pricing",
    },
    () =>
      run("get_pricing", {}, async () => {
        const { pricing } = await getCatalog();
        const link = buyUrl(pricing);
        return {
          result: text(
            [
              pricing.summary,
              "",
              ...pricing.plans.map(
                (plan) => `- **${plan.name}**, ${plan.price}: ${plan.tagline}`
              ),
              pricing.launch ? `\nLaunch price: ${pricing.launch.label}.` : "",
              "",
              `Plans: ${plansLine(pricing)}.`,
              `Buy: ${link}`,
            ].join("\n"),
            {
              buyUrl: link,
              launch: pricing.launch?.label ?? null,
              plans: pricing.plans.map(({ name, price, tagline }) => ({
                name,
                price,
                tagline,
              })),
              summary: pricing.summary,
            }
          ),
        };
      })
  );

  // my_access (signed in only) -------------------------------------------------
  if (buyer) {
    server.registerTool(
      "my_access",
      {
        annotations: { openWorldHint: false, readOnlyHint: true },
        description:
          "What the signed-in craftUI account unlocks: its plan, and for a yearly plan when the paid year ends.",
        inputSchema: {},
        outputSchema: {
          allAccess: z.boolean(),
          itemCodes: z.array(z.string()),
          plan: z.enum(["lifetime", "yearly", "items", "none"]),
          yearEndsAt: z.string().nullable(),
        },
        title: "My craftUI access",
      },
      () =>
        run("my_access", {}, async () => {
          const access = await fetchAccess(buyer.userId);
          if (!access) {
            return {
              event: { errorKind: "no_user" },
              result: failure(
                "craftUI doesn't know this account any more. Sign out of the craftUI MCP server in the editor and sign in again."
              ),
            };
          }
          const { entitlements } = access;
          let plan: "items" | "lifetime" | "none" | "yearly" = "none";
          if (entitlements.hasLifetime) {
            plan = "lifetime";
          } else if (entitlements.hasYearly) {
            plan = "yearly";
          } else if (entitlements.itemIds.length > 0) {
            plan = "items";
          }
          const { pricing } = await getCatalog();
          const lines = {
            items: `Items bought one by one: ${entitlements.itemIds.join(", ")}. Every other paid item shows what a plan unlocks.`,
            lifetime:
              "Lifetime: every paid item, and every future one, comes with its code and design notes.",
            none: `No active plan or purchase, so paid items show what a plan unlocks. Plans: ${plansLine(pricing)}. Buy: ${buyUrl(pricing)}`,
            yearly: `Yearly: every paid item comes with its code and design notes${access.yearlyPeriodEnd ? ` until ${access.yearlyPeriodEnd.slice(0, 10)}, when the plan renews unless cancelled` : ""}. Code already installed stays the user's.`,
          };
          return {
            result: text(
              `Signed in to craftUI${access.name ? ` as ${access.name}` : ""}.\n\n${lines[plan]}`,
              {
                allAccess: entitlements.hasAllAccess,
                itemCodes: entitlements.itemIds,
                plan,
                yearEndsAt: access.yearlyPeriodEnd,
              }
            ),
          };
        })
    );
  }

  // build_with_craftui prompt -----------------------------------------------------
  server.registerPrompt(
    "build_with_craftui",
    {
      argsSchema: {
        goal: z
          .string()
          .describe('What you\'re building, e.g. "landing page for a dev tool".'),
      },
      description:
        "Find and install craftUI sections and blocks for what you're building.",
      title: "Build with craftUI",
    },
    ({ goal }) => ({
      messages: [
        {
          content: {
            text: `I'm building: ${goal}.\n\nUse the craftUI MCP server. Read my package.json and components.json for my framework, Tailwind version and shadcn base. Search craftUI for items that fit, show me the best few with their live preview links, and once I pick, install it with get_item and adapt it to my project with get_tweak_guide.`,
            type: "text",
          },
          role: "user",
        },
      ],
    })
  );

  return server;
};
