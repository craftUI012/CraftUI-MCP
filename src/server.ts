import { OAuthProvider } from "@cloudflare/workers-oauth-provider";
import startHandler from "@tanstack/react-start/server-entry";

import { FALLBACK_SITE_ORIGIN } from "@/constants/site";

import { agentFile } from "./server/agent-files";
import { clearOldText } from "./server/cleanup";
import { dashboardAuthRoute } from "./server/dashboard-auth";
import { handleMcp } from "./server/handle";
import type { BuyerProps } from "./server/signin";
import { signInRoute } from "./server/signin";

// The Worker. Cloudflare's OAuth provider sits in front:
// - /mcp/pro (craftUI-Pro) needs a buyer's token; with one, it reaches handleMcp with the
//   buyer (ctx.props). Without, the provider answers 401 with the sign-in
//   metadata, which is how the editor knows to open /authorize.
// - /token, /register and the /.well-known metadata are the provider's own.
// - Everything else is the site: the sign-in steps (src/server/signin.ts),
//   the dashboard's admin sign-in (src/server/dashboard-auth.ts),
//   the files for crawlers and agents (src/server/agent-files.ts), then
//   TanStack Start (pages, docs, the open /mcp).

const DAY = 24 * 60 * 60;

// Tokens are bound to one resource URL. Online that's
// https://mcp.craftui.space/mcp/pro; on this machine, the localhost
// address the test runs on. Any other host gets the live one.
const originOf = (request: Request) => {
  const url = new URL(request.url);
  return url.hostname === "localhost" || url.hostname === "127.0.0.1"
    ? url.origin
    : FALLBACK_SITE_ORIGIN;
};

const providerFor = (origin: string) =>
  new OAuthProvider<Env>({
    // Access tokens last an hour; the editor refreshes them by itself.
    // A grant lasts a year at most and ends after 60 days unused. Access is
    // checked on every call anyway, so a lapsed plan stops at once.
    accessTokenTTL: 60 * 60,
    apiHandler: {
      fetch: (request, _env, ctx) =>
        handleMcp(request, (ctx as unknown as { props: BuyerProps }).props),
    },
    apiRoute: "/mcp/pro",
    authorizeEndpoint: "/authorize",
    clientRegistrationEndpoint: "/register",
    defaultHandler: {
      fetch: async (request, env) =>
        (await signInRoute(
          request,
          env as Parameters<typeof signInRoute>[1]
        )) ??
        (await dashboardAuthRoute(request, env)) ??
        (await agentFile(request)) ??
        startHandler.fetch(request),
    },
    refreshTokenIdleTTL: 60 * DAY,
    refreshTokenTTL: 365 * DAY,
    resourceMetadata: {
      resource: `${origin}/mcp/pro`,
      resource_name: "craftUI-Pro",
    },
    // offline_access: ChatGPT asks for it to get refresh tokens.
    scopesSupported: ["items", "offline_access"],
    tokenEndpoint: "/token",
  });

const providers = new Map<string, OAuthProvider<Env>>();

export default {
  fetch(request, env, ctx) {
    const origin = originOf(request);
    let provider = providers.get(origin);
    if (!provider) {
      provider = providerFor(origin);
      providers.set(origin, provider);
    }
    return provider.fetch(request, env, ctx);
  },
  // Daily: the 90-day text cleanup (src/server/cleanup.ts).
  scheduled(_controller, _env, ctx) {
    ctx.waitUntil(
      clearOldText().then(
        (count) => console.log(`[cleanup] cleared text from ${count} records`),
        (error: unknown) => console.error("[cleanup] failed", error)
      )
    );
  },
} satisfies ExportedHandler<Env>;
