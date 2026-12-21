// pnpm smoke: calls every tool on a running craftUI MCP server the way an
// editor does (the official MCP client over Streamable HTTP) and checks the
// answers. MCP_URL picks the server (default: local dev on port 3100).
//
//   pnpm smoke
//   MCP_URL=https://mcp.craftui.space/mcp pnpm smoke
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

import {
  REPLAY_INSTALL,
  REPLAY_ITEM,
  REPLAY_STEPS,
} from "../components/home/replay-session.ts";

const url = new URL(process.env.MCP_URL ?? "http://localhost:3100/mcp");
const client = new Client({ name: "craftui-smoke", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(url));

let failed = 0;
const check = (label, ok, detail = "") => {
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? `  ${detail}` : ""}`);
  if (!ok) {
    failed += 1;
  }
};
const call = async (name, args = {}) => {
  const started = Date.now();
  const result = await client.callTool({ arguments: args, name });
  const text = result.content?.map((part) => part.text ?? "").join("\n") ?? "";
  return { ms: Date.now() - started, result, text };
};

const info = client.getServerVersion();
check("initialize", info?.name === "craftui", `${info?.name} ${info?.version}`);
check(
  "instructions",
  (client.getInstructions() ?? "").includes("search_items")
);

const { tools } = await client.listTools();
const names = tools.map((tool) => tool.name).toSorted();
check("tools/list", names.length === 6, names.join(", "));

const { prompts } = await client.listPrompts();
check("prompts/list", prompts.some((p) => p.name === "build_with_craftui"));

const filters = await call("list_filters");
const libraries = filters.result.structuredContent?.libraries ?? [];
check(
  "list_filters",
  libraries.length > 0 && !filters.result.isError,
  `${libraries.map((l) => `${l.slug} ${l.items}`).join(", ")} (${filters.ms} ms)`
);

const found = await call("search_items", {
  framework: "next",
  goal: "SaaS landing page",
  query: "pricing",
});
const results = found.result.structuredContent?.results ?? [];
check(
  "search_items",
  results.length > 0,
  `${found.result.structuredContent?.total} matches: ${results
    .slice(0, 3)
    .map((r) => r.name)
    .join(", ")} (${found.ms} ms)`
);

const none = await call("search_items", {
  library: "isometrics",
  query: "zzqqx qqzzv",
});
check(
  "search_items, no match",
  none.result.structuredContent?.total === 0 && none.text.includes("alone"),
  none.text.split("\n").slice(0, 4).join(" | ")
);

const badFilter = await call("search_items", { library: "sectons" });
check(
  "search_items, misspelt filter",
  badFilter.result.isError === true && badFilter.text.includes("Allowed"),
  badFilter.text.slice(0, 80)
);

const free = await call("get_item", {
  framework: "vite",
  item: "feedback-switch",
  shadcnBase: "radix",
  tailwind: "3",
});
check(
  "get_item, free",
  free.text.includes("## Files") && free.text.includes("DESIGN.md"),
  `${free.text.length} chars (${free.ms} ms)`
);

const paidName =
  results.find((r) => r.paid)?.name ??
  (await call("search_items", { price: "paid" })).result.structuredContent
    ?.results[0]?.name;
const paid = await call("get_item", { goal: "pricing page", item: paidName });
check(
  "get_item, paid without access",
  !paid.text.includes("## Files") && paid.text.includes("Buy:"),
  `${paidName}: ${paid.text.split("\n")[0]}`
);

// The home page replays a real session (components/home/replay-session.ts):
// the server must still answer it the same way.
const replaySearch = REPLAY_STEPS.find(
  (step) => step.kind === "tool" && step.name === "search_items"
);
const replayArgs = Object.fromEntries(
  [...replaySearch.args.matchAll(/(\w+): "([^"]*)"/g)].map(([, key, value]) => [
    key,
    value,
  ])
);
const replayFound = await call("search_items", { ...replayArgs, pageSize: 3 });
const replayItem = await call("get_item", { item: REPLAY_ITEM });
check(
  "home page replay",
  replayFound.result.structuredContent?.results?.[0]?.name === REPLAY_ITEM &&
    // The registry's origin differs locally; the command and path don't.
    replayItem.text.includes("npx shadcn@latest add ") &&
    replayItem.text.includes(new URL(REPLAY_INSTALL.split(" ").at(-1)).pathname),
  `first: ${replayFound.result.structuredContent?.results?.[0]?.name}`
);

const unknown = await call("get_item", { item: "feedbak-swich" });
check(
  "get_item, misspelt name",
  unknown.result.isError === true && unknown.text.includes("feedback-switch"),
  unknown.text.split("\n").slice(0, 3).join(" | ")
);

const tweak = await call("get_tweak_guide", {
  change: "dark mode and slower animation",
  item: "feedback-switch",
});
check(
  "get_tweak_guide",
  !tweak.result.isError && tweak.text.includes("## "),
  tweak.text
    .split("\n")
    .filter((line) => line.startsWith("## "))
    .join(" | ")
);

const problem = await call("report_problem", {
  error: "Module not found: Can't resolve 'motion/react'",
  framework: "next",
  item: "feedback-switch",
  stage: "build",
});
check(
  "report_problem",
  problem.text.includes("motion"),
  problem.text.split("\n").slice(0, 3).join(" | ")
);

const pricing = await call("get_pricing");
check(
  "get_pricing",
  (pricing.result.structuredContent?.plans ?? []).length === 2 &&
    pricing.text.includes("utm_source=mcp"),
  `${pricing.result.structuredContent?.plans
    .map((p) => `${p.name} ${p.price}`)
    .join(", ")}; launch: ${pricing.result.structuredContent?.launch}`
);

await client.close();
console.log(failed === 0 ? "\nAll checks passed." : `\n${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
