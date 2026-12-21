import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";

import { callerOf, record } from "./events";
import { buildServer } from "./mcp";
import type { BuyerProps } from "./signin";

// One MCP request, for both addresses: /mcp (anyone, no sign-in) and
// /mcp/pro (craftUI-Pro: a signed-in buyer, through the OAuth provider in
// src/server.ts). Stateless: a fresh server and transport per POST, so any
// Worker instance can answer and nothing is kept between requests. JSON
// answers, no event stream: every tool answers in one go.

export const CORS = {
  "Access-Control-Allow-Headers":
    "Authorization, Content-Type, Mcp-Protocol-Version, Mcp-Session-Id, Last-Event-ID",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, WWW-Authenticate",
};

export const withCors = (response: Response) => {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(CORS)) {
    headers.set(name, value);
  }
  return new Response(response.body, {
    headers,
    status: response.status,
    statusText: response.statusText,
  });
};

export const notAllowed = () =>
  withCors(
    Response.json(
      {
        error: {
          code: -32_000,
          message: "This server is stateless: send JSON-RPC with POST.",
        },
        id: null,
        jsonrpc: "2.0",
      },
      { headers: { Allow: "POST, OPTIONS" }, status: 405 }
    )
  );

// The client's name and version arrive once, in `initialize`; later calls
// only have the User-Agent (events.ts reads both).
interface JsonRpcMessage {
  method?: string;
  params?: { clientInfo?: { name?: string; version?: string } };
}

const clientInfoOf = async (request: Request) => {
  try {
    const body = (await request.clone().json()) as
      | JsonRpcMessage
      | JsonRpcMessage[];
    const first = Array.isArray(body) ? body[0] : body;
    return first?.method === "initialize"
      ? (first.params?.clientInfo ?? null)
      : null;
  } catch {
    return null;
  }
};

/** Answers one MCP request; `buyer` is null on the open address. */
export const handleMcp = async (
  request: Request,
  buyer: BuyerProps | null
): Promise<Response> => {
  if (request.method === "OPTIONS") {
    return new Response(null, { headers: CORS, status: 204 });
  }
  if (request.method !== "POST") {
    return notAllowed();
  }
  const clientInfo = await clientInfoOf(request);
  const caller = await callerOf(request, clientInfo, buyer?.userId ?? null);
  // A new connection: the one moment the editor says who it is.
  if (clientInfo) {
    record(caller, "initialize", 0, { ok: true });
  }
  const server = buildServer(caller, buyer);
  const transport = new WebStandardStreamableHTTPServerTransport({
    enableJsonResponse: true,
    sessionIdGenerator: undefined,
  });
  await server.connect(transport);
  return withCors(await transport.handleRequest(request));
};
