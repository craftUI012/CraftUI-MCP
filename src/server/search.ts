import { normalize } from "./catalog";
import type { Catalog, CatalogItem } from "./types";

// search_items: plain word matching over what an agent knows about an item
// (title, name, categories, use cases, tags, description), weighted so a
// match in the title counts more than one in the description. Filters
// narrow first. Small catalogue (a few hundred items): no index needed.

export type Price = "any" | "free" | "paid";

export interface SearchInput {
  category?: string;
  library?: string;
  page?: number;
  pageSize?: number;
  price?: Price;
  query?: string;
  style?: string;
  type?: string;
}

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "for",
  "i",
  "in",
  "me",
  "my",
  "need",
  "of",
  "on",
  "or",
  "something",
  "the",
  "to",
  "want",
  "with",
]);

const words = (text: string) =>
  normalize(text)
    .split(" ")
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));

// A word matches a field word when they're equal, or when the shorter, at
// least 4 letters long, starts the longer ("setting" ↔ "settings").
const matches = (word: string, fieldWords: string[]) =>
  fieldWords.some(
    (candidate) =>
      candidate === word ||
      (word.length >= 4 && candidate.startsWith(word)) ||
      (candidate.length >= 4 && word.startsWith(candidate))
  );

const fields = (item: CatalogItem): [string[], number][] => [
  [words(item.title), 6],
  [words(item.name), 4],
  [words(item.categories.map((c) => c.label).join(" ")), 4],
  [words(item.useCases.join(" ")), 3],
  [words([...item.types, ...item.styles].map((t) => t.label).join(" ")), 2],
  [words(item.library), 2],
  [words(item.description), 1],
];

const score = (item: CatalogItem, query: string[]) => {
  if (query.length === 0) {
    return 1;
  }
  const itemFields = fields(item);
  let total = 0;
  let matched = 0;
  for (const word of query) {
    const best = Math.max(
      0,
      ...itemFields.map(([fieldWords, weight]) =>
        matches(word, fieldWords) ? weight : 0
      )
    );
    total += best;
    matched += best > 0 ? 1 : 0;
  }
  // Every word should count: an item matching all of them beats one that
  // matches a single word many times.
  return matched === 0 ? 0 : total * (matched / query.length) ** 2;
};

export type FilterName = "category" | "library" | "style" | "type";

/** Each filter's allowed values, to check what the agent sent. */
export const allowedValues = (catalog: Catalog, filter: FilterName) => {
  switch (filter) {
    case "category": {
      const parents = catalog.filters.categories
        .map((category) => category.parent)
        .filter((parent): parent is string => Boolean(parent));
      return [
        ...new Set([
          ...catalog.filters.categories.map((category) => category.slug),
          ...parents,
        ]),
      ];
    }
    case "library": {
      return catalog.filters.libraries.map((library) => library.slug);
    }
    case "style": {
      return catalog.filters.styles.map((style) => style.slug);
    }
    case "type": {
      return catalog.filters.types.map((type) => type.slug);
    }
    default: {
      return [];
    }
  }
};

const passes = (
  item: CatalogItem,
  input: Pick<SearchInput, FilterName | "price">
) =>
  (!input.library || item.library === input.library) &&
  (!input.category ||
    item.categories.some(
      (category) =>
        category.slug === input.category || category.parent === input.category
    )) &&
  (!input.type || item.types.some((type) => type.slug === input.type)) &&
  (!input.style || item.styles.some((style) => style.slug === input.style)) &&
  (!input.price ||
    input.price === "any" ||
    (input.price === "free" ? !item.paid : item.paid));

export const search = (catalog: Catalog, input: SearchInput) => {
  const query = words(input.query ?? "");
  const pageSize = Math.min(Math.max(input.pageSize ?? 10, 1), 25);
  const page = Math.max(input.page ?? 1, 1);

  const ranked = catalog.items
    .filter((item) => passes(item, input))
    .map((item) => ({ item, score: score(item, query) }))
    .filter(({ score: value }) => value > 0)
    // Best match first; free before paid on a tie, then by title.
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(a.item.paid) - Number(b.item.paid) ||
        a.item.title.localeCompare(b.item.title)
    );

  const results = ranked
    .slice((page - 1) * pageSize, page * pageSize)
    .map(({ item }) => item);

  // Nothing matched: how many each part of the request gets on its own, so
  // the agent can see which one to drop.
  let alone: Record<string, number> | null = null;
  if (ranked.length === 0) {
    alone = {};
    if (query.length > 0) {
      alone.query = catalog.items.filter((item) => score(item, query) > 0)
        .length;
    }
    for (const filter of [
      "library",
      "category",
      "type",
      "style",
      "price",
    ] as const) {
      if (input[filter] && input[filter] !== "any") {
        alone[filter] = catalog.items.filter((item) =>
          passes(item, { [filter]: input[filter] })
        ).length;
      }
    }
  }

  return {
    alone,
    page,
    pageSize,
    pages: Math.max(Math.ceil(ranked.length / pageSize), 1),
    queryWords: query,
    results,
    total: ranked.length,
  };
};
