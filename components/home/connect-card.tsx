"use client";

import { ArrowRightIcon } from "lucide-react";
import { useState } from "react";

import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MCP_SERVERS } from "@/constants/links";
import type { McpServerName } from "@/constants/links";

// The home page's "Add it to your editor" card: one tab per editor, each
// with the shortest way in and a link to its full guide (content/docs/connect).
// The switch above picks craftUI or craftUI-Pro, and every snippet follows.

interface Editor {
  // A one-click install link, where the editor has one.
  oneClick?: (name: McpServerName, url: string) => string;
  guide: string;
  label: string;
  note?: (name: McpServerName) => string;
  snippet?: (name: McpServerName, url: string) => string;
  value: string;
}

const EDITORS: Editor[] = [
  {
    guide: "/docs/connect/claude-code",
    label: "Claude Code",
    note: (name) =>
      name === "craftUI-Pro"
        ? "Then type /mcp in Claude Code, pick craftUI-Pro and choose Authenticate."
        : "Add --scope user before the name to have it in every project.",
    snippet: (name, url) => `claude mcp add --transport http ${name} ${url}`,
    value: "claude-code",
  },
  {
    guide: "/docs/connect/cursor",
    label: "Cursor",
    oneClick: (name, url) =>
      `cursor://anysphere.cursor-deeplink/mcp/install?name=${encodeURIComponent(name)}&config=${encodeURIComponent(btoa(JSON.stringify({ url })))}`,
    snippet: (name, url) =>
      JSON.stringify({ mcpServers: { [name]: { url } } }, null, 2),
    value: "cursor",
  },
  {
    guide: "/docs/connect/vs-code",
    label: "VS Code",
    oneClick: (name, url) =>
      `https://vscode.dev/redirect?url=${encodeURIComponent(`vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name, type: "http", url }))}`)}`,
    snippet: (name, url) =>
      `code --add-mcp '${JSON.stringify({ name, type: "http", url })}'`,
    value: "vs-code",
  },
  {
    guide: "/docs/connect/codex",
    label: "Codex",
    note: (name) =>
      name === "craftUI-Pro"
        ? "Then sign in: codex mcp login craftUI-Pro"
        : "Covers the Codex CLI, its IDE extension and the ChatGPT desktop app.",
    snippet: (name, url) => `codex mcp add ${name} --url ${url}`,
    value: "codex",
  },
  {
    guide: "/docs/connect/claude",
    label: "Claude",
    note: (name) =>
      `On claude.ai: Customize → Connectors → Add → Add custom connector, then paste the address. ${
        name === "craftUI-Pro"
          ? "Keep the OAuth sign-in Claude detects, then click Connect."
          : "It needs no sign-in."
      }`,
    value: "claude",
  },
  {
    guide: "/docs/connect/chatgpt",
    label: "ChatGPT",
    note: (name) =>
      `Plugins → + → Add custom MCP server, paste the address, then ${
        name === "craftUI-Pro" ? "OAuth" : "No authentication"
      }. On Business, Enterprise and Edu.`,
    value: "chatgpt",
  },
  {
    guide: "/docs/connect/gemini-cli",
    label: "Gemini CLI",
    note: (name) =>
      name === "craftUI-Pro"
        ? "Then run /mcp auth craftUI-Pro inside Gemini CLI."
        : "Add -s user before the name to have it everywhere.",
    snippet: (name, url) => `gemini mcp add --transport http ${name} ${url}`,
    value: "gemini-cli",
  },
  {
    guide: "/docs/connect/devin-desktop",
    label: "Devin Desktop",
    note: () => "Or in the app: Customize → MCPs → add the address.",
    snippet: (name, url) => `devin mcp add ${name} ${url}`,
    value: "devin-desktop",
  },
];

const Snippet = ({ value }: { value: string }) => (
  <div className="bg-code text-code-foreground relative rounded-lg">
    <pre className="no-scrollbar overflow-x-auto py-3.5 pr-14 pl-4 font-mono text-sm">
      {value}
    </pre>
    <CopyButton
      value={value}
      className="absolute top-2 right-2"
      size="icon-sm"
    />
  </div>
);

export const ConnectCard = () => {
  const [name, setName] = useState<McpServerName>("craftUI");
  const url = MCP_SERVERS[name].url;

  return (
    <div className="bg-muted/60 dark:bg-muted/40 shadow-card flex flex-col gap-5 rounded-xl p-4 md:p-6">
      <Tabs
        value={name}
        onValueChange={(next) => setName(next as McpServerName)}
      >
        <TabsList aria-label="Which address">
          {Object.keys(MCP_SERVERS).map((key) => (
            <TabsTrigger key={key} value={key} className="px-3">
              {key}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Tabs defaultValue="claude-code" className="gap-4">
        <TabsList
          aria-label="Your editor"
          className="no-scrollbar h-auto w-full justify-start overflow-x-auto bg-transparent p-0"
        >
          {EDITORS.map((editor) => (
            <TabsTrigger
              key={editor.value}
              value={editor.value}
              className="data-active:bg-background h-8 flex-none px-3"
            >
              {editor.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {EDITORS.map((editor) => (
          <TabsContent
            key={editor.value}
            value={editor.value}
            className="flex flex-col gap-3"
          >
            {editor.snippet ? (
              <Snippet value={editor.snippet(name, url)} />
            ) : (
              <Snippet value={url} />
            )}
            {editor.note && (
              <p className="text-muted-foreground">{editor.note(name)}</p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {editor.oneClick && (
                <Button
                  nativeButton={false}
                  render={<a href={editor.oneClick(name, url)} />}
                >
                  Add {name} to {editor.label}
                </Button>
              )}
              <Button
                variant="ghost"
                nativeButton={false}
                render={<a href={editor.guide} />}
              >
                {editor.label} guide
                <ArrowRightIcon data-icon="inline-end" />
              </Button>
            </div>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
};
