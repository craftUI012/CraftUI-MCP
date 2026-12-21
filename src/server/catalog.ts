import { fetchCatalog } from "./craftui";
import type { Catalog, CatalogItem } from "./types";

// The catalog changes only when craftUI deploys, so each Worker instance
// keeps it for a few minutes instead of asking on every tool call.
const FRESH_MS = 5 * 60 * 1000;

let cached: { at: number; catalog: Catalog } | null = null;
let pending: Promise<Catalog> | null = null;

export const getCatalog = async (): Promise<Catalog> => {
  if (cached && Date.now() - cached.at < FRESH_MS) {
    return cached.catalog;
  }
  pending ??= fetchCatalog()
    .then((catalog) => {
      cached = { at: Date.now(), catalog };
      return catalog;
    })
    .finally(() => {
      pending = null;
    });
  try {
    return await pending;
  } catch (error) {
    // craftUI didn't answer: an older copy is better than nothing.
    if (cached) {
      return cached.catalog;
    }
    throw error;
  }
};

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replaceAll(/[^a-z0-9]+/g, " ")
    .trim();

/** An item by its name, product code or exact title. */
export const findItem = (catalog: Catalog, query: string) => {
  const wanted = normalize(query);
  const code = query.trim().toUpperCase();
  return catalog.items.find(
    (item) =>
      item.name === query.trim() ||
      item.id === code ||
      normalize(item.name) === wanted ||
      normalize(item.title) === wanted
  );
};

const distance = (a: string, b: string) => {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j];
      row[j] =
        a[i - 1] === b[j - 1]
          ? previous
          : 1 + Math.min(previous, row[j], row[j - 1]);
      previous = current;
    }
  }
  return row[b.length];
};

/** The names closest to a query that matched nothing, best first. */
export const closestItems = (
  catalog: Catalog,
  query: string,
  count = 5
): CatalogItem[] => {
  const wanted = normalize(query);
  return catalog.items
    .map((item) => {
      const name = normalize(item.name);
      const title = normalize(item.title);
      const contains =
        name.includes(wanted) || title.includes(wanted) || wanted.includes(name);
      const score = Math.min(distance(wanted, name), distance(wanted, title));
      return { item, score: contains ? score - 100 : score };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, count)
    .map(({ item }) => item);
};

export { normalize };
