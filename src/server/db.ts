import { env } from "cloudflare:workers";
import type { Db } from "mongodb";

// The same MongoDB as the craftUI site (MONGODB_URI, a secret set in the
// Cloudflare dashboard). A Worker can't keep a connection between requests,
// so each use opens one and closes it after. Without MONGODB_URI (a local
// run with no database) nothing is written and the tools still answer.
//
// The driver loads on first use, not with the server: `vite dev` can't run
// it in workerd (a CommonJS require deep inside), and this way dev still
// answers every tool, only without writing events. Builds bundle it fine.

export const hasDatabase = () => Boolean(env.MONGODB_URI);

export const withDb = async <T>(use: (db: Db) => Promise<T>): Promise<T> => {
  const { MongoClient } = await import("mongodb");
  const client = new MongoClient(env.MONGODB_URI, {
    maxPoolSize: 1,
    serverSelectionTimeoutMS: 5000,
  });
  try {
    await client.connect();
    return await use(client.db());
  } finally {
    await client.close();
  }
};
