import { isMarkdownPreferred } from "fumadocs-core/negotiation";

import { ROUTES } from "@/constants/routes";
import { CRAFTUI_ORIGIN, META_THEME_COLORS, SITE } from "@/constants/site";

import { OPEN_URL, PRO_URL } from "./pitch";
import { listTools } from "./tools-list";

// The files crawlers and agents read, in the same formats craftUI serves:
// robots.txt, sitemap.xml, the web manifest, llms.txt, llms-full.txt, and a
// Markdown copy of every docs page (/docs/<page>.md, or /docs/<page> asked
// for as Markdown). Answered before the pages (src/server.ts).

const TEXT = "text/plain; charset=utf-8";
const CACHE = "public, max-age=3600";

const respond = (
  body: string | null,
  type: string,
  init: { headers?: Record<string, string>; status?: number } = {}
) =>
  new Response(body, {
    headers: { "Cache-Control": CACHE, "Content-Type": type, ...init.headers },
    status: init.status ?? 200,
  });

const absolute = (path: string) =>
  `${SITE.URL}${path === ROUTES.HOME ? "" : path}`;

const docsSource = async () => (await import("@/lib/source")).source;

// --- robots.txt ------------------------------------------------------------

const robots = () =>
  [
    "User-agent: *",
    "Allow: /",
    // Sign-in steps, the MCP endpoints and the OAuth endpoints are for
    // editors, not search results.
    "Disallow: /connect/",
    "Disallow: /authorize",
    "Disallow: /auth/",
    "Disallow: /register",
    "Disallow: /token",
    `Disallow: ${ROUTES.MCP_OPEN}`,
    "Disallow: /dashboard",
    "Content-Signal: ai-train=yes, search=yes, ai-input=yes",
    "",
    `Sitemap: ${SITE.URL}${ROUTES.SITEMAP}`,
    "",
  ].join("\n");

// --- sitemap.xml -------------------------------------------------------------

const sitemap = async () => {
  const pages = (await docsSource()).getPages();
  const entries = [
    { path: ROUTES.HOME, priority: "1" },
    ...pages.map((page) => ({ path: page.url, priority: "0.8" })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map(
    (entry) => `<url>
<loc>${absolute(entry.path)}</loc>
<changefreq>weekly</changefreq>
<priority>${entry.priority}</priority>
</url>`
  )
  .join("\n")}
</urlset>
`;
};

// --- manifest ---------------------------------------------------------------

const manifest = () =>
  JSON.stringify({
    background_color: META_THEME_COLORS.dark,
    categories: ["design", "developer", "productivity"],
    description: SITE.DESCRIPTION.META,
    display: "standalone",
    icons: [
      { purpose: "any", sizes: "192x192", src: "/android-chrome-192x192.png", type: "image/png" },
      { purpose: "any", sizes: "512x512", src: "/android-chrome-512x512.png", type: "image/png" },
      {
        purpose: "maskable",
        sizes: "512x512",
        src: "/android-chrome-maskable-512x512.png",
        type: "image/png",
      },
      { purpose: "any", sizes: "any", src: "/favicon.svg", type: "image/svg+xml" },
    ],
    id: ROUTES.HOME,
    lang: "en-US",
    name: SITE.TITLE,
    short_name: SITE.NAME,
    start_url: ROUTES.HOME,
    theme_color: META_THEME_COLORS.light,
  });

// --- llms.txt ----------------------------------------------------------------

const CONNECT = `## Connect

Two addresses. Most people want the first; craftUI buyers add the second.

- **craftUI** (free, no sign-in): \`${OPEN_URL}\`. Search everything, read design notes, install free items whole. Paid items answer with what a plan unlocks.
- **craftUI-Pro** (buyers): \`${PRO_URL}\`. The editor asks the user to sign in to craftUI once (email and magic link, the same as the site); paid items their plan covers then come with their code and design notes.

Claude Code:

\`\`\`bash
claude mcp add --transport http craftUI ${OPEN_URL}
claude mcp add --transport http craftUI-Pro ${PRO_URL}
\`\`\`

Any other editor: add an HTTP (streamable HTTP) MCP server with the address above. No API key and no token to paste.`;

const toolsMarkdown = async () => {
  const [open, pro] = await Promise.all([
    listTools({ pro: false }),
    listTools({ pro: true }),
  ]);
  const proOnly = pro.tools.filter(
    (tool) => !open.tools.some((other) => other.name === tool.name)
  );
  const line = (tool: { description: string; name: string }) =>
    `- \`${tool.name}\`: ${tool.description.split("\n")[0]}`;
  return `## Tools

${open.tools.map(line).join("\n")}
${proOnly.map((tool) => `${line(tool)} (craftUI-Pro only)`).join("\n")}

Prompts:

${open.prompts.map(line).join("\n")}`;
};

const docsIndex = async () => {
  const pages = (await docsSource()).getPages();
  return `## Documentation

${pages
  .map(
    (page) =>
      `- [${page.data.title}](${absolute(page.url)}.md)${page.data.description ? `: ${page.data.description}` : ""}`
  )
  .join("\n")}`;
};

const llms = async () => `# ${SITE.NAME}

> ${SITE.DESCRIPTION.LONG}

${CONNECT}

${await toolsMarkdown()}

${await docsIndex()}

## craftUI

- [craftUI](${CRAFTUI_ORIGIN}): the library itself, with live previews of every item
- [craftUI llms.txt](${CRAFTUI_ORIGIN}/llms.txt): craftUI's own index for agents
- [Pricing](${CRAFTUI_ORIGIN}/pricing.md): what a plan includes

## Machine-readable Resources

- [Full documentation](${SITE.URL}${ROUTES.LLMS_FULL})
- [Sitemap](${SITE.URL}${ROUTES.SITEMAP})
`;

const llmsFull = async () => {
  const { getLLMText } = await import("@/lib/source");
  const pages = (await docsSource()).getPages();
  const texts = await Promise.all(pages.map((page) => getLLMText(page)));
  return `${await llms()}
---

${texts.join("\n\n---\n\n")}
`;
};

// --- docs as Markdown --------------------------------------------------------

const markdown = (body: string, canonical: string, status = 200) =>
  respond(body, "text/markdown; charset=utf-8", {
    headers: {
      Link: `<${absolute(canonical)}>; rel="canonical"`,
      "x-markdown-tokens": String(Math.ceil(body.length / 4)),
    },
    status,
  });

const docsMarkdown = async (pathname: string) => {
  const path = pathname.replace(/\.md$/, "").replace(/\/$/, "");
  const slugs = path
    .slice(ROUTES.DOCS.length)
    .split("/")
    .filter(Boolean)
    .map((slug) => decodeURIComponent(slug));
  const source = await docsSource();
  const page = source.getPage(slugs);
  if (!page) {
    return markdown(
      `# Not found

There's no docs page at ${absolute(path)}. Every page is listed in ${SITE.URL}${ROUTES.LLMS}.`,
      path,
      404
    );
  }
  const { getLLMText } = await import("@/lib/source");
  return markdown(await getLLMText(page), page.url);
};

// --- routing -----------------------------------------------------------------

const isDocsPath = (pathname: string) =>
  pathname === ROUTES.DOCS ||
  pathname === `${ROUTES.DOCS}.md` ||
  pathname.startsWith(`${ROUTES.DOCS}/`);

/** The file this request asks for, or null when it's a page. */
export const agentFile = async (request: Request) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return null;
  }
  const { pathname } = new URL(request.url);
  switch (pathname) {
    case ROUTES.ROBOTS:
      return respond(robots(), TEXT);
    case ROUTES.SITEMAP:
      return respond(await sitemap(), "application/xml; charset=utf-8");
    case ROUTES.MANIFEST:
      return respond(manifest(), "application/manifest+json");
    case ROUTES.LLMS:
      return respond(await llms(), TEXT);
    case ROUTES.LLMS_FULL:
      return respond(await llmsFull(), TEXT);
    case ROUTES.HOME:
      // The home page, asked for as Markdown, is the index for agents.
      return isMarkdownPreferred(request)
        ? markdown(await llms(), ROUTES.HOME)
        : null;
    default:
      if (
        isDocsPath(pathname) &&
        (pathname.endsWith(".md") || isMarkdownPreferred(request))
      ) {
        return docsMarkdown(pathname);
      }
      return null;
  }
};
