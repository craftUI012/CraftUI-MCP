// This site's own details, in the same shape as craftUI's constants/site.ts,
// so the craftUI files copied by brand:sync (lib/utils.ts, hooks) work
// unchanged. Owned by this project: brand:sync never overwrites it.

export const FALLBACK_SITE_ORIGIN = "https://mcp.craftui.space" as const;

// The main craftUI site, which this one belongs to.
export const CRAFTUI_ORIGIN = "https://www.craftui.space" as const;

// From VITE_SITE_URL (.env locally, the build settings in Cloudflare's
// dashboard online), like craftUI's NEXT_PUBLIC_SITE_URL.
const getBaseUrl = () => {
  const fromEnv = import.meta.env.VITE_SITE_URL as string | undefined;
  if (fromEnv) {
    return fromEnv.replace(/\/$/, "");
  }
  if (import.meta.env.DEV) {
    return "http://localhost:3000";
  }
  return FALLBACK_SITE_ORIGIN;
};

const baseUrl = getBaseUrl();

export const SITE = {
  AUTHOR: {
    NAME: "Indranil",
    X: "https://x.com/Nil_phy_dreamer",
  },
  DESCRIPTION: {
    LONG: "The craftUI MCP server connects AI editors such as Claude Code, Cursor, ChatGPT and VS Code to craftUI, the shadcn/ui library of landing-page sections, product blocks, micro-interactions, WebGL backgrounds and isometric illustrations. Your editor can search craftUI, read each component's design notes, install it into your project and adapt it to your stack. Free components work without an account; craftUI buyers sign in with their email to use the paid ones.",
    META: "Connect Claude Code, Cursor and ChatGPT to craftUI: search, install and adapt shadcn/ui sections, blocks and interactions from your AI editor.",
    SHORT:
      "craftUI's MCP server: your AI editor finds, installs and adapts craftUI components.",
  },
  KEYWORDS: [
    "craftUI",
    "craftUI MCP",
    "MCP server",
    "shadcn MCP",
    "shadcn/ui",
    "Claude Code",
    "Cursor",
    "ChatGPT",
    "react components",
    "tailwindcss",
  ] as const,
  LOGO: `${CRAFTUI_ORIGIN}/logo/logo-512.png`,
  NAME: "craftUI MCP",
  OG_IMAGE: `${CRAFTUI_ORIGIN}/og-card.png`,
  REGISTRY: CRAFTUI_ORIGIN,
  TITLE: "craftUI MCP: craftUI Components in Your AI Editor",
  URL: baseUrl,
};

export const META_THEME_COLORS = {
  dark: "#09090b",
  light: "#ffffff",
};

export const UTM_PARAMS = {
  utm_source: new URL(baseUrl).hostname,
};
