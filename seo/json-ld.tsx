import { LINK } from "@/constants/links";
import { ROUTES } from "@/constants/routes";
import { CRAFTUI_ORIGIN, SITE } from "@/constants/site";

import type { Head } from "./head";

// The site's JSON-LD, in the shape craftUI's seo/json-ld.tsx uses: one
// script per node. The Organization is craftUI's own, with craftUI's @id, so
// search engines read this site as part of craftUI rather than a stranger;
// the WebSite and the MCP server (a SoftwareApplication, where craftUI has
// its SoftwareSourceCode) are published by it.

const ORGANIZATION_ID = `${CRAFTUI_ORIGIN}/#organization`;
const FOUNDER_ID = `${CRAFTUI_ORIGIN}/#founder`;
const WEBSITE_ID = `${SITE.URL}/#website`;
const APP_ID = `${SITE.URL}/#app`;

// `<` escaped, as craftUI does, so text can never close the script tag.
const script = (data: Record<string, unknown>) => ({
  children: JSON.stringify({ "@context": "https://schema.org", ...data }).replaceAll(
    "<",
    String.raw`<`
  ),
  type: "application/ld+json",
});

const absolute = (path: string) =>
  `${SITE.URL}${path === ROUTES.HOME ? "" : path.startsWith("/") ? path : `/${path}`}`;

export const siteJsonLd = (): Head => ({
  scripts: [
    script({
      "@id": WEBSITE_ID,
      "@type": "WebSite",
      description: SITE.DESCRIPTION.META,
      inLanguage: "en-US",
      name: SITE.NAME,
      publisher: { "@id": ORGANIZATION_ID },
      url: SITE.URL,
    }),
    script({
      "@id": APP_ID,
      "@type": "SoftwareApplication",
      applicationCategory: "DeveloperApplication",
      applicationSubCategory: "MCP server",
      author: { "@id": FOUNDER_ID },
      codeRepository: LINK.GITHUB,
      description: SITE.DESCRIPTION.LONG,
      isPartOf: { "@id": `${CRAFTUI_ORIGIN}/#website` },
      keywords: SITE.KEYWORDS.join(", "),
      name: SITE.NAME,
      // The server is free to connect: free items come whole; paid items
      // need a craftUI plan, sold on craftUI's pricing page.
      offers: {
        "@type": "Offer",
        availability: "https://schema.org/InStock",
        description:
          "Free to connect. Free craftUI items come with their code; paid items need a craftUI plan.",
        name: "Free",
        price: "0",
        priceCurrency: "USD",
        url: `${CRAFTUI_ORIGIN}/pricing`,
      },
      operatingSystem: "Any",
      publisher: { "@id": ORGANIZATION_ID },
      url: SITE.URL,
    }),
    script({
      "@id": ORGANIZATION_ID,
      "@type": "Organization",
      founder: { "@id": FOUNDER_ID },
      logo: {
        "@type": "ImageObject",
        height: 512,
        url: SITE.LOGO,
        width: 512,
      },
      name: "craftUI",
      sameAs: [LINK.CRAFTUI_GITHUB, LINK.GITHUB_ORG],
      url: CRAFTUI_ORIGIN,
    }),
  ],
});

// Rendered in a page's body, as craftUI's docs pages do.
export const BreadcrumbJsonLd = ({
  items,
}: {
  items: { name: string; path: string }[];
}) => {
  const { children, type } = script({
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      item: absolute(item.path),
      name: item.name,
      position: index + 1,
    })),
  });
  return <script dangerouslySetInnerHTML={{ __html: children }} type={type} />;
};

export const faqJsonLd = (items: { answer: string; question: string }[]): Head => ({
  scripts: [
    script({
      "@type": "FAQPage",
      mainEntity: items.map((item) => ({
        "@type": "Question",
        acceptedAnswer: { "@type": "Answer", text: item.answer },
        name: item.question,
      })),
    }),
  ],
});
