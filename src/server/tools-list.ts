import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { JsonSchemaValidatorResult } from "@modelcontextprotocol/sdk/validation/types.js";

import { buildServer } from "./mcp";

// The tools and prompts as an editor sees them, asked of the server itself
// over an in-memory connection, so the docs and agent files can never
// disagree with the server. `pro`: craftUI-Pro's list (adds my_access).

const skipCheck = <T>(input: unknown): JsonSchemaValidatorResult<T> => ({
  data: input as T,
  errorMessage: undefined,
  valid: true,
});

export interface ToolSummary {
  description: string;
  name: string;
  title: string;
}

export const listTools = async ({ pro }: { pro: boolean }) => {
  const server = buildServer(
    { client: null, clientVersion: null, userId: null, visitor: "docs" },
    pro ? { name: "", userId: "" } : null
  );
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  // This client only reads the lists and never checks a tool's output, and
  // the SDK's default schema checker generates code, which Workers forbid.
  const client = new Client(
    { name: "craftui-docs", version: "1.0.0" },
    { jsonSchemaValidator: { getValidator: <T>() => skipCheck<T> } }
  );
  await server.connect(serverSide);
  await client.connect(clientSide);
  try {
    const [{ tools }, { prompts }] = await Promise.all([
      client.listTools(),
      client.listPrompts(),
    ]);
    return {
      prompts: prompts.map((prompt) => ({
        description: prompt.description ?? "",
        name: prompt.name,
        title: prompt.title ?? prompt.name,
      })),
      tools: tools.map(
        (tool): ToolSummary => ({
          description: tool.description ?? "",
          name: tool.name,
          title: tool.title ?? tool.annotations?.title ?? tool.name,
        })
      ),
    };
  } finally {
    await client.close();
  }
};
