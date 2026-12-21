// Secrets: set in the Cloudflare dashboard (craftui-mcp → Settings →
// Variables and secrets), and locally in .dev.vars. The code reads them by
// name only.
declare namespace Cloudflare {
  interface Env {
    MONGODB_URI: string;
  }
}
