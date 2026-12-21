import { MCP_SERVERS } from "@/constants/links";

import type { Catalog, CatalogItem, Pricing } from "./types";

export const OPEN_URL = MCP_SERVERS.craftUI.url;
export const PRO_URL = MCP_SERVERS["craftUI-Pro"].url;

// What a paid item looks like to someone without access: what it is, where
// to try it free, what buying unlocks, the real prices and the launch line,
// a buy link, and free items that do a similar job. Facts and links only:
// it never tells the model what to say (editors distrust tool text that
// gives the model orders), and every claim comes from the site's own data.

export const buyUrl = (pricing: Pricing, item?: string) => {
  const url = new URL(pricing.url);
  url.searchParams.set("utm_source", "mcp");
  url.searchParams.set("utm_medium", "mcp");
  url.searchParams.set("utm_campaign", "craftui-mcp");
  if (item) {
    url.searchParams.set("utm_content", item);
  }
  return url.toString();
};

export const plansLine = (pricing: Pricing) => {
  const plans = pricing.plans
    .map(
      (plan) =>
        `${plan.name} ${plan.price}${plan.kind === "yearly" ? " a year" : " once"}`
    )
    .join(" · ");
  return pricing.launch
    ? `${plans} (launch price, ${pricing.launch.label.toLowerCase()})`
    : plans;
};

/** Free items that share a category (or its parent) or a type. */
export const freeAlternatives = (
  catalog: Catalog,
  item: CatalogItem,
  count = 3
) => {
  const categories = new Set(
    item.categories.flatMap((category) => [category.slug, category.parent])
  );
  const types = new Set(item.types.map((type) => type.slug));
  return catalog.items
    .filter((candidate) => !candidate.paid && candidate.name !== item.name)
    .map((candidate) => ({
      candidate,
      score:
        candidate.categories.filter(
          (category) =>
            categories.has(category.slug) || categories.has(category.parent)
        ).length *
          2 +
        candidate.types.filter((type) => types.has(type.slug)).length +
        (candidate.library === item.library ? 1 : 0),
    }))
    .filter(({ score }) => score > 1)
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map(({ candidate }) => candidate);
};

export const pitch = (
  catalog: Catalog,
  item: CatalogItem,
  reason: "not_signed_in" | "no_access"
) => {
  const alternatives = freeAlternatives(catalog, item);
  const lines = [
    `# ${item.title} (paid${item.id ? `, ${item.id}` : ""})`,
    "",
    item.description,
    "",
    `Try it live, free: ${item.docsUrl}`,
  ];
  if (item.previewImage) {
    lines.push(`Screenshot: ${item.previewImage}`);
  }
  if (item.previewVideo) {
    lines.push(`Video: ${item.previewVideo}`);
  }
  if (item.useCases.length > 0) {
    lines.push("", "Good for:", ...item.useCases.map((use) => `- ${use}`));
  }
  lines.push(
    "",
    "## Access",
    "",
    reason === "no_access"
      ? "The signed-in account has no plan or purchase that covers this item, so its code and design notes aren't included."
      : "This is a paid item, so its code and design notes aren't included without a plan.",
    "",
    "A plan unlocks this item and every other craftUI item: the full source, its DESIGN.md (every value and rule the design depends on, for an agent to adapt it safely) and one-command installs. Lifetime also includes every future item.",
    "",
    `Plans: ${plansLine(catalog.pricing)}.`,
    `Buy: ${buyUrl(catalog.pricing, item.name)}`
  );
  if (reason === "not_signed_in") {
    lines.push(
      "",
      `Already bought it? Connect craftUI-Pro instead, ${PRO_URL} (the editor asks to sign in once), then call get_item again.`
    );
  }
  if (alternatives.length > 0) {
    lines.push(
      "",
      "## Free items that do a similar job",
      "",
      ...alternatives.map(
        (alternative) =>
          `- ${alternative.title} (\`${alternative.name}\`): ${alternative.description} ${alternative.docsUrl}`
      )
    );
  }
  return { alternatives, text: lines.join("\n") };
};
