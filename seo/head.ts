import caveat from "@fontsource/caveat/files/caveat-latin-500-normal.woff2?url";
import geistMono from "@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url";
import geist from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import inter from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";

import { LINK } from "@/constants/links";
import { ROUTES } from "@/constants/routes";
import { CRAFTUI_ORIGIN, SITE } from "@/constants/site";

// The <head> tags craftUI's seo/metadata.ts makes (Next's Metadata API), made
// for TanStack Start's head(). Same tags, same order of meaning, so crawlers
// and link previews read this site exactly as they read craftUI
// (pnpm parity compares the two).
//
// baseHead: the site-wide tags, set once on the root route.
// createPageHead: one page's tags. Every page calls it; there is no default
// canonical (it would mark pages without their own as copies of the home).

type MetaTag =
  | { charSet: string }
  | { content: string; name: string }
  | { content: string; property: string }
  | { title: string };

interface LinkTag {
  as?: string;
  crossOrigin?: "anonymous";
  href: string;
  rel: string;
  sizes?: string;
  type?: string;
}

interface ScriptTag {
  children: string;
  type: string;
}

export interface Head {
  links?: LinkTag[];
  meta?: MetaTag[];
  scripts?: ScriptTag[];
}

// Cards are drawn by craftUI's own card route (/og), so they look exactly
// like craftUI's: the same frame, mark and type. The default card is the
// site's name and the first sentence of its description.
const OG_SIZE = { height: 630, width: 1200 } as const;

export const ogImageUrl = (title: string, description: string) => {
  const url = new URL("/og", CRAFTUI_ORIGIN);
  url.searchParams.set("title", title);
  url.searchParams.set("description", description);
  return url.toString();
};

const DEFAULT_OG = {
  alt: `${SITE.NAME}: ${SITE.DESCRIPTION.SHORT}`,
  url: ogImageUrl(SITE.NAME, SITE.DESCRIPTION.META.split(". ")[0] ?? ""),
};

const name = (key: string, content: string): MetaTag => ({ content, name: key });
const property = (key: string, content: string): MetaTag => ({
  content,
  property: key,
});

export const baseHead = (): Head => ({
  links: [
    // The latin files of craftUI's four fonts, preloaded as Next does.
    ...[geist, geistMono, inter, caveat].map((href) => ({
      as: "font",
      crossOrigin: "anonymous" as const,
      href,
      rel: "preload",
      type: "font/woff2",
    })),
    { href: LINK.GITHUB_ORG, rel: "author" },
    // The same icon files as craftUI (public/, copied by brand:sync).
    { href: "/favicon.ico", rel: "icon", sizes: "48x48" },
    { href: "/favicon-96x96.png", rel: "icon", sizes: "96x96", type: "image/png" },
    { href: "/favicon.svg", rel: "icon", sizes: "any", type: "image/svg+xml" },
    {
      href: "/apple-touch-icon.png",
      rel: "apple-touch-icon",
      sizes: "180x180",
      type: "image/png",
    },
    { href: ROUTES.MANIFEST, rel: "manifest" },
  ],
  meta: [
    { charSet: "utf-8" },
    name("viewport", "width=device-width, initial-scale=1"),
    name("application-name", SITE.NAME),
    name("keywords", SITE.KEYWORDS.join(",")),
    name("author", SITE.AUTHOR.NAME),
    name("creator", SITE.AUTHOR.NAME),
    name("publisher", SITE.AUTHOR.NAME),
    name("format-detection", "telephone=no, address=no, email=no"),
    name("category", "technology"),
    name("mobile-web-app-capable", "yes"),
    name("apple-mobile-web-app-title", SITE.NAME),
    name("apple-mobile-web-app-status-bar-style", "default"),
  ],
});

interface PageHeadOptions {
  description: string;
  // With noIndex: may search engines still follow the page's links?
  follow?: boolean;
  // Whether the page has a Markdown copy at <path>.md (docs pages do).
  markdown?: boolean;
  noIndex?: boolean;
  ogDescription?: string;
  // A page's own card; without one, the card shows its title and
  // description. `false` uses the site's default card.
  ogImage?: string | false;
  ogTitle?: string;
  ogType?: "article" | "website";
  path: string;
  // The page's title; " | craftUI MCP" is added unless `absoluteTitle`.
  title: string;
  absoluteTitle?: boolean;
}

export const createPageHead = ({
  absoluteTitle = false,
  description,
  follow = false,
  markdown = false,
  noIndex = false,
  ogDescription,
  ogImage,
  ogTitle,
  ogType = "website",
  path,
  title,
}: PageHeadOptions): Head => {
  const canonical = path.startsWith(ROUTES.HOME) ? path : `${ROUTES.HOME}${path}`;
  const url = `${SITE.URL}${canonical === ROUTES.HOME ? "" : canonical}`;
  const cardTitle = ogTitle ?? title;
  const cardDescription = ogDescription ?? description;
  const card =
    ogImage === false
      ? DEFAULT_OG
      : {
          alt: cardTitle,
          url: ogImage ?? ogImageUrl(cardTitle, cardDescription),
        };
  const robots = noIndex
    ? [
        name("robots", follow ? "noindex, follow" : "noindex, nofollow"),
        name("googlebot", follow ? "noindex, follow" : "noindex, nofollow"),
      ]
    : [
        name("robots", "follow, index"),
        name(
          "googlebot",
          "follow, index, max-image-preview:large, max-snippet:-1, max-video-preview:-1"
        ),
      ];

  return {
    links: [
      { href: url, rel: "canonical" },
      ...(markdown
        ? [{ href: `${url}.md`, rel: "alternate", type: "text/markdown" }]
        : []),
    ],
    meta: [
      { title: absoluteTitle ? title : `${title} | ${SITE.NAME}` },
      name("description", description),
      ...robots,
      property("og:title", cardTitle),
      property("og:description", cardDescription),
      property("og:url", url),
      property("og:site_name", SITE.NAME),
      property("og:type", ogType),
      property("og:locale", "en_US"),
      property("og:image", card.url),
      property("og:image:width", String(OG_SIZE.width)),
      property("og:image:height", String(OG_SIZE.height)),
      property("og:image:alt", card.alt),
      name("twitter:card", "summary_large_image"),
      name("twitter:title", cardTitle),
      name("twitter:description", cardDescription),
      name("twitter:image", card.url),
    ],
  };
};

/** Root and page heads together, page last (TanStack keeps the last of a kind). */
export const mergeHeads = (...heads: Head[]): Head => ({
  links: heads.flatMap((head) => head.links ?? []),
  meta: heads.flatMap((head) => head.meta ?? []),
  scripts: heads.flatMap((head) => head.scripts ?? []),
});
