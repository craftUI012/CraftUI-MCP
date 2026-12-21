import { hasDatabase, withDb } from "./db";

// Daily (wrangler.jsonc triggers): records older than 90 days lose the text
// the editor sent (search text, goal, change, error message). What's left,
// tools, items, editors and setup, holds nothing a person wrote. The privacy
// page (content/docs/privacy.mdx) promises this.

export const TEXT_DAYS = 90;
const TEXT_FIELDS = ["change", "error", "goal", "query"] as const;

export const clearOldText = async () => {
  if (!hasDatabase()) {
    return 0;
  }
  const before = new Date(Date.now() - TEXT_DAYS * 24 * 60 * 60 * 1000);
  const { modifiedCount } = await withDb((db) =>
    db.collection("mcp_events").updateMany(
      {
        $or: TEXT_FIELDS.map((field) => ({ [field]: { $exists: true } })),
        at: { $lt: before },
      },
      { $unset: Object.fromEntries(TEXT_FIELDS.map((field) => [field, ""])) }
    )
  );
  return modifiedCount;
};
