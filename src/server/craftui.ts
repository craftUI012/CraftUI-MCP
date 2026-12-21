import { env } from "cloudflare:workers";

import type { Catalog, ItemAnswer } from "./types";

// Calls to the craftUI site over the service binding (wrangler.jsonc
// `CRAFTUI` → craftUI-Pro/worker.ts `Internal`). The site is the single
// source of truth for items, files, access and sign-in; this server only
// asks. The address's host is only a label: the binding goes straight to
// the craftui Worker.

const SITE = "https://www.craftui.space";
const TIMEOUT_MS = 10_000;

export class CraftuiUnavailable extends Error {
  constructor(path: string, reason: string) {
    super(`craftUI didn't answer ${path} (${reason}).`);
    this.name = "CraftuiUnavailable";
  }
}

const call = async (path: string, init: RequestInit = {}) => {
  let response: Response;
  try {
    response = await env.CRAFTUI.fetch(
      new Request(`${SITE}/api/internal/mcp${path}`, {
        ...init,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    );
  } catch (error) {
    throw new CraftuiUnavailable(
      path,
      error instanceof Error ? error.message : String(error)
    );
  }
  return response;
};

export const fetchCatalog = async (): Promise<Catalog> => {
  const response = await call("/catalog");
  if (!response.ok) {
    throw new CraftuiUnavailable("/catalog", `HTTP ${response.status}`);
  }
  return response.json();
};

export const fetchItem = async (
  name: string,
  userId?: string
): Promise<ItemAnswer | null> => {
  const query = userId ? `?user=${encodeURIComponent(userId)}` : "";
  const response = await call(`/items/${encodeURIComponent(name)}${query}`);
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new CraftuiUnavailable(`/items/${name}`, `HTTP ${response.status}`);
  }
  return response.json();
};

export interface HandoffResult {
  entitlements: {
    hasAllAccess: boolean;
    hasLifetime: boolean;
    hasYearly: boolean;
    itemIds: string[];
  };
  isAdmin: boolean;
  user: { email: string; id: string; name: string };
}

/**
 * Trades the code craftUI's /mcp/connect sent back for the buyer behind it.
 * `callback` is this site's callback address the sign-in started with.
 * Returns the reason when craftUI refuses (expired, used, forged, …).
 */
export const exchangeHandoff = async (input: {
  callback: string;
  code: string;
  state: string;
}): Promise<{ ok: true; result: HandoffResult } | { ok: false; reason: string }> => {
  const response = await call("/handoff", {
    body: JSON.stringify(input),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
  if (response.status === 400) {
    const { error } = (await response.json()) as { error: string };
    return { ok: false, reason: error };
  }
  if (!response.ok) {
    throw new CraftuiUnavailable("/handoff", `HTTP ${response.status}`);
  }
  return { ok: true, result: (await response.json()) as HandoffResult };
};

export interface Access {
  entitlements: HandoffResult["entitlements"];
  isAdmin: boolean;
  name: string;
  yearlyPeriodEnd: string | null;
}

/** What a signed-in user's account unlocks right now (read fresh). */
export const fetchAccess = async (userId: string): Promise<Access | null> => {
  const response = await call(`/access?user=${encodeURIComponent(userId)}`);
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new CraftuiUnavailable("/access", `HTTP ${response.status}`);
  }
  return response.json();
};
