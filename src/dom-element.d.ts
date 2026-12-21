// Cloudflare's runtime types (worker-configuration.d.ts) declare an
// `Element` for HTMLRewriter whose `append(content)` hides the DOM's
// `append(...nodes)` (inherited from ParentNode) for browser code in this
// project, e.g. craftUI's hooks/use-copy-to-clipboard.ts. This adds the
// DOM's signature back beside it.
interface Element {
  append(...nodes: (Node | string)[]): void;
}
