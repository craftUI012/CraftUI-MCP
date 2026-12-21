// What the craftUI site answers over the binding (craftUI-Pro
// lib/mcp/catalog.ts and app/api/internal/mcp/*). Keep in step with it.

export interface Tag {
  label: string;
  slug: string;
}

export interface CategoryTag extends Tag {
  parent: string | null;
}

export interface ItemProp {
  default?: string | null;
  description: string;
  name: string;
  optional: boolean;
  type: string;
}

export interface CatalogItem {
  categories: CategoryTag[];
  client: boolean;
  component: string | null;
  dependencies: string[];
  description: string;
  docsUrl: string;
  files: string[];
  hasDesignNotes: boolean;
  id: string | null;
  import: string | null;
  library: string;
  name: string;
  paid: boolean;
  previewImage: string | null;
  previewVideo: string | null;
  props: ItemProp[];
  registryDependencies: string[];
  styles: Tag[];
  title: string;
  types: Tag[];
  useCases: string[];
}

export interface FilterValue extends Tag {
  items: number;
}

export interface Plan {
  kind: "lifetime" | "yearly";
  name: string;
  price: string;
  priceCents: number;
  tagline: string;
}

export interface Pricing {
  launch: { label: string } | null;
  plans: Plan[];
  summary: string;
  url: string;
}

export interface Catalog {
  filters: {
    categories: (FilterValue & { parent: string | null })[];
    libraries: FilterValue[];
    styles: FilterValue[];
    types: FilterValue[];
  };
  items: CatalogItem[];
  pricing: Pricing;
  site: string;
}

export interface RegistryFile {
  content?: string;
  path: string;
  target?: string;
  type: string;
}

export type ItemAnswer =
  | {
      access: "free" | "granted";
      item: CatalogItem;
      registryItem: { files?: RegistryFile[] };
    }
  | {
      access: "locked";
      item: CatalogItem;
      reason: "not_signed_in" | "no_access";
    };
