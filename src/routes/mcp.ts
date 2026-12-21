import { createFileRoute } from "@tanstack/react-router";

import { handleMcp } from "@/src/server/handle";

// The open MCP endpoint, https://mcp.craftui.space/mcp: free items, search,
// pricing, the pitch for paid items. No sign-in. Buyers connect
// craftUI-Pro, /mcp/pro, instead (src/server.ts), which adds their paid items.

export const Route = createFileRoute("/mcp")({
  server: {
    handlers: {
      DELETE: ({ request }) => handleMcp(request, null),
      GET: ({ request }) => handleMcp(request, null),
      OPTIONS: ({ request }) => handleMcp(request, null),
      POST: ({ request }) => handleMcp(request, null),
    },
  },
});
