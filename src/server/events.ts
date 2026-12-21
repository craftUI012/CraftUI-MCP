import { waitUntil } from "cloudflare:workers";

import { hasDatabase, withDb } from "./db";

// One record per tool call in `mcp_events`, written after the answer has
// gone (waitUntil), so nobody waits on analytics. What people search for,
// open, want to change and get stuck on: the dashboard (phase 5) reads it.
//
// Never stored: code, keys, emails, IP addresses. Text the agent sends
// (query, goal, change, error) is cut to 500 characters.

const TEXT_LIMIT = 500;

export interface Caller {
  client: string | null;
  clientVersion: string | null;
  /** The signed-in buyer's craftUI user ID (/mcp/buyer); null on /mcp. */
  userId: string | null;
  /** A daily, one-way ID for "same caller", so calls string into a journey. */
  visitor: string;
}

export interface ToolEvent {
  alternatives?: string[];
  change?: string;
  error?: string;
  errorKind?: string;
  filters?: Record<string, unknown>;
  fixes?: string[];
  framework?: string;
  gated?: boolean;
  goal?: string;
  item?: string;
  itemsReturned?: string[];
  ok: boolean;
  paid?: boolean;
  query?: string;
  resultCount?: number;
  shadcnBase?: string;
  stage?: string;
  tailwind?: string;
}

const cap = (text: string | undefined) =>
  text === undefined ? undefined : text.slice(0, TEXT_LIMIT);

export const record = (
  caller: Caller,
  tool: string,
  durationMs: number,
  event: ToolEvent
) => {
  if (!hasDatabase()) {
    return;
  }
  const document = {
    ...event,
    at: new Date(),
    change: cap(event.change),
    client: caller.client,
    clientVersion: caller.clientVersion,
    durationMs,
    error: cap(event.error),
    goal: cap(event.goal),
    itemsReturned: event.itemsReturned?.slice(0, 25),
    query: cap(event.query),
    tool,
    userId: caller.userId ?? undefined,
    visitor: caller.visitor,
  };
  // Drop empty fields so the documents stay small and easy to group.
  for (const [key, value] of Object.entries(document)) {
    if (value === undefined) {
      delete (document as Record<string, unknown>)[key];
    }
  }
  waitUntil(
    withDb((db) => db.collection("mcp_events").insertOne(document)).catch(
      (error: unknown) => {
        console.error("[mcp] event not written", error);
      }
    )
  );
};

const hex = (bytes: ArrayBuffer) =>
  [...new Uint8Array(bytes)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

/** Who is calling, from the request alone (no sign-in needed). */
export const callerOf = async (
  request: Request,
  clientInfo: { name?: string; version?: string } | null,
  userId: string | null
): Promise<Caller> => {
  const agent = request.headers.get("user-agent") ?? "";
  // "claude-code/2.1.4 (…)" → claude-code, 2.1.4
  const fromAgent = agent.match(/^([\w.-]+)\/([\w.+-]+)/);
  const day = new Date().toISOString().slice(0, 10);
  const ip = request.headers.get("cf-connecting-ip") ?? "";
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${day}|${ip}|${agent}`)
  );
  return {
    client: clientInfo?.name ?? fromAgent?.[1] ?? null,
    clientVersion: clientInfo?.version ?? fromAgent?.[2] ?? null,
    userId,
    visitor: hex(digest).slice(0, 16),
  };
};
