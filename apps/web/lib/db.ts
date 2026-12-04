import "server-only";
import { Pool } from "pg";
import { env } from "./env";

// Reuse one pool across hot reloads in dev
const globalForPg = globalThis as unknown as { pgPool?: Pool };

export function pool(): Pool {
  if (!globalForPg.pgPool) {
    globalForPg.pgPool = new Pool({ connectionString: env.databaseUrl, max: 10 });
  }
  return globalForPg.pgPool;
}
