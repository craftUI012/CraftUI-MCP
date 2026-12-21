// Links this site shares with craftUI (craftUI's constants/links.ts), plus
// its own repository. Owned by this project: brand:sync never overwrites it.

export const LINK = {
  CRAFTUI_GITHUB: "https://github.com/craftUI012/craftUI-Pro",
  GITHUB: "https://github.com/craftUI012/CraftUI-MCP",
  GITHUB_ORG: "https://github.com/craftUI012",
} as const;

// The two addresses (content/docs/connect). craftUI is free and never asks
// to sign in; craftUI-Pro is for buyers and signs in once with OAuth.
export const MCP_SERVERS = {
  craftUI: {
    url: "https://mcp.craftui.space/mcp",
  },
  "craftUI-Pro": {
    url: "https://mcp.craftui.space/mcp/pro",
  },
} as const;

export type McpServerName = keyof typeof MCP_SERVERS;
