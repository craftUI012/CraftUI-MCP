import { createFileRoute } from "@tanstack/react-router";

import { exchangeHandoff, fetchCatalog, fetchItem } from "@/src/server/craftui";

// Phase 1 check, development only: reads the catalog and items from craftUI
// over the service binding. Removed once the MCP tools use it (phase 2).
export const Route = createFileRoute("/api/bridge-check")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!import.meta.env.DEV) {
          return new Response("Not found", { status: 404 });
        }
        const url = new URL(request.url);
        const name = url.searchParams.get("item");
        const user = url.searchParams.get("user") ?? undefined;
        const body = name
          ? await fetchItem(name, user)
          : await fetchCatalog();
        return Response.json(body);
      },
      POST: async ({ request }) => {
        if (!import.meta.env.DEV) {
          return new Response("Not found", { status: 404 });
        }
        return Response.json(await exchangeHandoff(await request.json()));
      },
    },
  },
});
