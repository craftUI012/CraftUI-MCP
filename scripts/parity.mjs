// Proves this site's output matches craftUI's: the code differs (TanStack
// Start here, Next.js on vinext there), what visitors and crawlers get must not.
//
//   pnpm parity                        against the live craftUI site
//   CRAFTUI_URL=http://localhost:3000 pnpm parity
//   MCP_URL=http://localhost:3200 pnpm parity   (a build already running)
//
// Without MCP_URL it builds this site and starts the production build
// (`vite preview`, Cloudflare's local runtime) on port 3200, because craftUI
// is compared as it ships: minified. The dev server's CSS is not minified, so
// it would differ in spelling only (150ms vs .15s, oklch() vs lab()).
//
// Checks, each pass or fail:
//   1. brand files   the copied craftUI files are byte-identical (brand:check)
//   2. head tags     each page pair has the same kinds of <head> tags, as the
//                    server sends them (what crawlers read): meta names and
//                    properties, link rels, JSON-LD types, the Organization @id
//   3. tokens        every CSS custom property on :root and .dark has the same
//                    computed value, in light and in dark
//   4. base text     the body's font, size, colours and smoothing match
//   5. fonts load    each of craftUI's four font families really loads here
//
// Framework plumbing (script chunks, module preloads) is left out of 2:
// those differ by design and crawlers ignore them.

import { spawn, spawnSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright";

const CRAFTUI = (process.env.CRAFTUI_URL ?? "https://www.craftui.space").replace(/\/$/, "");
const PREVIEW_PORT = 3200;
const MCP = (process.env.MCP_URL ?? `http://localhost:${PREVIEW_PORT}`).replace(/\/$/, "");

let preview;
if (!process.env.MCP_URL) {
  console.log("Building this site…");
  const build = spawnSync("pnpm", ["exec", "vite", "build"], { encoding: "utf8" });
  if (build.status !== 0) {
    console.error(build.stdout, build.stderr);
    process.exit(1);
  }
  preview = spawn(
    "pnpm",
    ["exec", "vite", "preview", "--port", String(PREVIEW_PORT), "--strictPort"],
    { stdio: "ignore" }
  );
  const ready = async () => {
    for (let i = 0; i < 120; i++) {
      try {
        if ((await fetch(`${MCP}/`)).ok) {
          return true;
        }
      } catch {
        // not up yet
      }
      await sleep(500);
    }
    return false;
  };
  if (!(await ready())) {
    preview.kill();
    console.error(`The production build didn't start on port ${PREVIEW_PORT}.`);
    process.exit(1);
  }
}

// [this site's path, craftUI's path of the same kind]
const PAGE_PAIRS = [
  ["/", "/"],
  // craftUI's /docs redirects to /about; its installation guide is the
  // plain docs article this site's docs pages match. Its docs pages also
  // preload the fonts its live item previews use (Roboto Flex, Instrument
  // Serif, Anton); this site has no previews, so only the count differs.
  ["/docs", "/docs/installation", ["count link rel=preload type=font/woff2"]],
];

// Head tags that differ on purpose, with the reason. Everything else must
// match craftUI kind for kind.
const ALLOWED_DIFFERENCES = new Map([
  // Search Console's tag verifies www.craftui.space only; this subdomain is
  // verified on its own (or through a Domain property).
  ["meta name=google-site-verification", "Search Console verifies www only"],
]);

// JSON-LD node types that stand for each other: craftUI describes its code
// (SoftwareSourceCode), this site the server (SoftwareApplication).
const SAME_JSON_LD_TYPE = new Map([["SoftwareApplication", "SoftwareSourceCode"]]);

// Head tags that belong to one framework's loading, not to the page.
const PLUMBING = new Set([
  "link rel=modulepreload",
  "link rel=preload",
  "link rel=stylesheet",
  "script module",
  "script (js)",
]);

const results = [];
const record = (name, problems) => {
  results.push({ name, problems });
  console.log(`${problems.length === 0 ? "pass" : "FAIL"}  ${name}`);
  for (const problem of problems) {
    console.log(`      ${problem}`);
  }
};

// 1. Brand files.
{
  const run = spawnSync("node", ["scripts/brand-sync.mjs", "--check"], {
    encoding: "utf8",
  });
  const lines = `${run.stdout}${run.stderr}`.trim().split("\n");
  record("brand files", run.status === 0 ? [] : lines.filter((l) => !l.startsWith("Checked")));
}

// 2. Head tags.
const attr = (tag, name) =>
  (tag.match(new RegExp(`\\s${name}="([^"]*)"`, "i")) ?? [])[1];

const headOf = async (url) => {
  const response = await fetch(url, {
    headers: { "user-agent": "Mozilla/5.0 (craftUI parity check)" },
  });
  const html = await response.text();
  const head = html.split(/<\/head>/i)[0];
  const kinds = new Map();
  for (const tag of head.match(/<(meta|link|script|title)\b[^>]*>/gi) ?? []) {
    let kind;
    if (/^<meta/i.test(tag)) {
      const name = attr(tag, "name");
      const property = attr(tag, "property");
      kind = name
        ? `meta name=${name}`
        : property
          ? `meta property=${property}`
          : attr(tag, "charset") !== undefined || /charset/i.test(tag)
            ? "meta charset"
            : "meta (other)";
    } else if (/^<link/i.test(tag)) {
      const type = attr(tag, "type");
      kind = `link rel=${attr(tag, "rel")}${type ? ` type=${type}` : ""}`;
    } else if (/^<script/i.test(tag)) {
      kind = `script ${attr(tag, "type") ?? "(js)"}`;
    } else {
      kind = "title";
    }
    if (!PLUMBING.has(kind)) {
      kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
    }
  }
  const jsonLd = [
    ...head.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi),
  ].flatMap(([, body]) => {
    try {
      const data = JSON.parse(body);
      return (data["@graph"] ?? [data]).map((node) => ({
        id: node["@id"],
        type: node["@type"],
      }));
    } catch {
      return [{ type: "(unreadable JSON-LD)" }];
    }
  });
  const lang = (html.match(/<html[^>]*\slang="([^"]*)"/i) ?? [])[1];
  return { jsonLd, kinds, lang, status: response.status };
};

for (const [ours, theirs, allowedHere = []] of PAGE_PAIRS) {
  const problems = [];
  const [mine, craftui] = await Promise.all([
    headOf(`${MCP}${ours}`),
    headOf(`${CRAFTUI}${theirs}`),
  ]);
  if (mine.status !== 200) {
    problems.push(`${MCP}${ours} answered ${mine.status}`);
  }
  if (mine.lang !== craftui.lang) {
    problems.push(`<html lang>: craftUI "${craftui.lang}", here "${mine.lang}"`);
  }
  for (const [kind, count] of craftui.kinds) {
    const here = mine.kinds.get(kind) ?? 0;
    if (ALLOWED_DIFFERENCES.has(kind)) {
      continue;
    }
    if (here === 0) {
      problems.push(`missing   ${kind}`);
    } else if (here !== count && !allowedHere.includes(`count ${kind}`)) {
      problems.push(`count     ${kind}: craftUI ${count}, here ${here}`);
    }
  }
  for (const kind of mine.kinds.keys()) {
    if (!craftui.kinds.has(kind)) {
      problems.push(`extra     ${kind}`);
    }
  }
  const types = (list) =>
    list
      .map((node) => SAME_JSON_LD_TYPE.get(String(node.type)) ?? String(node.type))
      .sort()
      .join(", ");
  if (types(mine.jsonLd) !== types(craftui.jsonLd)) {
    problems.push(`JSON-LD types: craftUI [${types(craftui.jsonLd)}], here [${types(mine.jsonLd)}]`);
  }
  const organization = (list) =>
    list.find((node) => node.type === "Organization")?.id;
  if (organization(craftui.jsonLd) && organization(mine.jsonLd) !== organization(craftui.jsonLd)) {
    problems.push(`Organization @id must be craftUI's: ${organization(craftui.jsonLd)}`);
  }
  record(`head tags  ${ours}  ↔  craftUI ${theirs}`, problems);
}

// 3 and 4. Tokens and base text, in a real browser.
const browser = await chromium.launch();

const readPage = async (url, scheme) => {
  const page = await browser.newPage({ colorScheme: scheme });
  // "load", not "networkidle": craftUI's home keeps streaming card videos.
  await page.goto(url, { timeout: 60_000, waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  // Let the theme script and providers settle.
  await page.waitForTimeout(500);
  const data = await page.evaluate(() => {
    // name → whether it comes from Tailwind's theme layer. Tailwind writes a
    // theme variable only when the site's code uses it, so those are compared
    // only when both sites have them; every other root token must match.
    const names = new Map();
    const walk = (rules, layer) => {
      for (const rule of rules) {
        const inner = rule instanceof CSSLayerBlockRule ? rule.name : layer;
        if (rule.cssRules) {
          walk(rule.cssRules, inner);
        }
        if (rule.style && /:root|\.dark\b|^html\b/.test(rule.selectorText ?? "")) {
          for (const property of rule.style) {
            if (property.startsWith("--") && !names.has(property)) {
              names.set(property, inner === "theme");
            }
          }
        }
      }
    };
    for (const sheet of document.styleSheets) {
      try {
        walk(sheet.cssRules, "");
      } catch {
        // a stylesheet from another origin: not readable, not ours
      }
    }
    const root = getComputedStyle(document.documentElement);
    const tokens = {};
    const themeTokens = [];
    for (const [name, fromTheme] of names) {
      tokens[name] = root.getPropertyValue(name).trim();
      if (fromTheme) {
        themeTokens.push(name);
      }
    }
    const body = getComputedStyle(document.body);
    return {
      base: {
        "background-color": body.backgroundColor,
        color: body.color,
        "font-family (first)": body.fontFamily.split(",")[0],
        "font-size": body.fontSize,
        "-webkit-font-smoothing": body.webkitFontSmoothing,
        "line-height": body.lineHeight,
      },
      themeTokens,
      tokens,
    };
  });
  await page.close();
  return data;
};

// Next names a font "__Geist_a1b2c3"; Fontsource names it "Geist Variable".
// Same font files: compare the family name itself.
const fontName = (value) =>
  value
    .replaceAll(/["']/g, "")
    .replace(/^__/, "")
    .replace(/_[\da-f]{6,}$/i, "")
    .replace(/(_Fallback)$/i, "")
    .replace(/ Variable$/i, "")
    .replaceAll("_", " ")
    .trim()
    .toLowerCase();

// Font tokens hold those generated names too.
const FONT_TOKENS = /^--font-/;

for (const scheme of ["light", "dark"]) {
  const [mine, craftui] = await Promise.all([
    readPage(`${MCP}/`, scheme),
    readPage(`${CRAFTUI}/`, scheme),
  ]);
  const tokenProblems = [];
  // Only tokens with a value at the page root on craftUI: variables a single
  // component sets on its own element read empty there and aren't page tokens.
  const rootTokens = Object.entries(craftui.tokens).filter(([, value]) => value !== "");
  for (const [name, value] of rootTokens) {
    const here = mine.tokens[name];
    const same = FONT_TOKENS.test(name)
      ? fontName(value.split(",")[0] ?? "") === fontName((here ?? "").split(",")[0] ?? "")
      : here === value;
    if (here === undefined || here === "") {
      // --tw-* are Tailwind's internal helpers (gradients, shadows…), also
      // written only when a class needs them.
      if (!craftui.themeTokens.includes(name) && !name.startsWith("--tw-")) {
        tokenProblems.push(`missing   ${name} (craftUI: ${value})`);
      }
    } else if (!same) {
      tokenProblems.push(`differs   ${name}: craftUI ${value}, here ${here}`);
    }
  }
  record(`tokens (${scheme}, ${rootTokens.length} custom properties)`, tokenProblems);

  const baseProblems = [];
  for (const [name, value] of Object.entries(craftui.base)) {
    const here = mine.base[name];
    const same = name.startsWith("font-family")
      ? fontName(value) === fontName(here)
      : here === value;
    if (!same) {
      baseProblems.push(`${name}: craftUI ${value}, here ${here}`);
    }
  }
  record(`base text (${scheme})`, baseProblems);
}

// 5. Fonts load. The CSS can name the right family while its file 404s
// (it did: the page then quietly used the system font), so each of craftUI's
// four families must actually load here, in the weight craftUI uses.
{
  const page = await browser.newPage();
  await page.goto(`${MCP}/`, { waitUntil: "networkidle" });
  const failed = await page.evaluate(async () => {
    const wanted = [
      '400 16px "Geist Variable"',
      '400 16px "Geist Mono Variable"',
      '400 16px "Inter Variable"',
      '500 16px "Caveat"',
    ];
    const results = await Promise.all(
      wanted.map(async (font) => {
        const faces = await document.fonts.load(font).catch(() => []);
        return faces.some((face) => face.status === "loaded") ? null : font;
      })
    );
    return results.filter(Boolean);
  });
  record(
    "fonts load",
    failed.map((font) => `didn't load: ${font}`)
  );
  await page.close();
}

await browser.close();
preview?.kill();

const failed = results.filter((result) => result.problems.length > 0);
console.log(
  `\n${results.length - failed.length} of ${results.length} checks pass (craftUI: ${CRAFTUI}, here: ${MCP}).`
);
process.exit(failed.length > 0 ? 1 : 0);
