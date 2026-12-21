// pnpm seed:events: demo events in the TEST database, so the dashboard can
// be designed and checked with realistic volume. Every seeded record has
// `seed: true`; `--clear` removes them and nothing else. Refuses any
// database whose name doesn't end in _test.
//
//   pnpm seed:events [--days 90] [--clear]
import { MongoClient } from "mongodb";

process.loadEnvFile(".dev.vars");
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db();
if (!db.databaseName.endsWith("_test")) {
  console.error(`Refusing: "${db.databaseName}" isn't a test database.`);
  process.exit(1);
}
const events = db.collection("mcp_events");
const { deletedCount } = await events.deleteMany({ seed: true });
if (process.argv.includes("--clear")) {
  console.log(`Removed ${deletedCount} seeded events.`);
  await client.close();
  process.exit(0);
}

const daysArg = process.argv.indexOf("--days");
const DAYS = daysArg > 0 ? Number(process.argv[daysArg + 1]) : 90;

// A fixed seed, so two runs draw the same story.
let state = 42;
const random = () => {
  state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
  return state / 2_147_483_648;
};
const pick = (list) => list[Math.floor(random() * list.length)];
const weighted = (entries) => {
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let roll = random() * total;
  for (const [value, w] of entries) {
    roll -= w;
    if (roll <= 0) return value;
  }
  return entries[0][0];
};

const FREE = ["hero-section-03", "hero-section-05", "feedback-switch", "subscribe-button", "theme-button", "dither-gradient", "pin-screen", "word-wheel", "hold-to-confirm"];
const PAID = ["hero-section-06", "hero-section-08", "api-keys", "flat-sidebar", "inset-sidebar", "usage-dashboard", "billing-settings", "agent-approval", "testimonials-section", "feature-section-06", "gooey-search", "bloom-menu"];
const SEARCHES = [
  ["hero section for a developer tool", 30], ["settings page sidebar", 22], ["pricing page", 18],
  ["dashboard with charts", 16], ["api keys table", 9], ["testimonials", 12], ["dark mode toggle", 10],
  ["animated background for hero", 14], ["onboarding checklist", 8], ["file upload dropzone", 7],
  ["kanban board", 6], ["chat input with attachments", 9], ["empty state illustration", 8],
  ["command palette", 7], ["date range picker", 5], ["footer with newsletter", 6],
];
const NOTHING = new Set(["pricing page", "onboarding checklist", "file upload dropzone", "kanban board", "date range picker", "command palette"]);
const GOALS = [
  ["landing page for a devtools startup", 20], ["admin dashboard for a SaaS", 16], ["portfolio for a designer", 9],
  ["settings area for a b2b app", 12], ["marketing site for an AI product", 14], ["internal tool for support", 5],
];
const CHANGES = [
  ["dark mode only", 10], ["make it a vertical list", 7], ["use our brand blue", 12], ["slower animation", 6],
  ["remove the avatars", 4], ["compact rows for tables", 5], ["right to left layout", 2],
];
const ERRORS = [
  ["build", "Module not found: Can't resolve '@/components/ui/badge'"],
  ["typecheck", "Property 'render' does not exist on type 'ButtonProps'"],
  ["install", "The item at https://www.craftui.space/r/… was not found"],
  ["runtime", "Hydration failed because the server rendered text didn't match the client"],
];
const CLIENTS = [["claude-code", 46], ["cursor", 24], ["Visual Studio Code", 14], ["codex-mcp-client", 8], ["gemini-cli-mcp-client", 4], ["claude-ai", 4]];
const FRAMEWORKS = [["next", 64], ["vite", 22], ["tanstack-start", 10], ["remix", 4]];
const TAILWIND = [["4", 82], ["3", 18]];
const BASES = [["base-ui", 58], ["radix", 42]];
const BUYERS = ["6adf0aa037a55f9dbfae7584", "5f0c1e2d3b4a596877665544", "64b2a1c0d9e8f7a6b5c4d3e2"];

const docs = [];
const now = Date.now();
const DAY = 86_400_000;
for (let d = DAYS - 1; d >= 0; d -= 1) {
  // Growth over the window, a weekly dip, some noise.
  const weekday = new Date(now - d * DAY).getUTCDay();
  const base = 6 + ((DAYS - d) / DAYS) * 26;
  const sessions = Math.round(base * (weekday === 0 || weekday === 6 ? 0.55 : 1) * (0.8 + random() * 0.4));
  for (let s = 0; s < sessions; s += 1) {
    const pro = random() < 0.18;
    const userId = pro ? pick(BUYERS) : undefined;
    const visitor = `seed${d}-${s}`.padEnd(16, "0").slice(0, 16);
    const client = weighted(CLIENTS);
    const framework = weighted(FRAMEWORKS);
    const tailwind = weighted(TAILWIND);
    const shadcnBase = weighted(BASES);
    const goal = random() < 0.6 ? weighted(GOALS) : undefined;
    let at = now - d * DAY - Math.floor(random() * DAY * 0.9);
    const push = (event) => {
      at += 4_000 + Math.floor(random() * 40_000);
      docs.push({
        at: new Date(Math.min(at, now)),
        client,
        durationMs: Math.round(80 + random() * 420),
        seed: true,
        visitor,
        ...(userId ? { userId } : {}),
        ...event,
      });
    };
    const query = weighted(SEARCHES);
    const nothing = NOTHING.has(query) && random() < 0.8;
    const found = nothing ? [] : [...new Set(Array.from({ length: 4 }, () => (random() < 0.4 ? pick(FREE) : pick(PAID))))];
    push({ filters: {}, goal, itemsReturned: found, ok: true, query, resultCount: found.length ? 8 + Math.floor(random() * 30) : 0, tool: "search_items" });
    if (!found.length || random() < 0.25) continue;
    const item = pick(found);
    const paid = PAID.includes(item);
    const gated = paid && !pro;
    push({ framework, gated, goal, item, ok: true, paid, shadcnBase, tailwind, tool: "get_item", ...(gated ? { alternatives: [pick(FREE)] } : {}) });
    if (!gated && random() < 0.35) {
      push({ change: weighted(CHANGES), framework, gated: false, goal, item, ok: true, paid, shadcnBase, tailwind, tool: "get_tweak_guide" });
    }
    if (!gated && random() < 0.08) {
      const [stage, error] = pick(ERRORS);
      push({ error, fixes: [pick(["missing_ui_component", "base_mismatch", "tailwind_v3"])], framework, item, ok: true, shadcnBase, stage, tailwind, tool: "report_problem" });
    }
    if (random() < 0.01) {
      push({ errorKind: "site_unavailable", ok: false, tool: pick(["search_items", "get_item"]) });
    }
  }
}
await events.insertMany(docs);
console.log(`Seeded ${docs.length} events over ${DAYS} days into "${db.databaseName}" (replaced ${deletedCount}).`);
await client.close();
