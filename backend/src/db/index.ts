import dotenv from "dotenv";
dotenv.config();

import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema/index.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is missing in backend/.env");
}

// Retry transient UND_ERR_SOCKET / terminated fetch errors on Windows
neonConfig.fetchFunction = async (
  input: Parameters<typeof fetch>[0],
  init?: Parameters<typeof fetch>[1],
) => {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await fetch(input, init);
    } catch (err: any) {
      lastErr = err;
      const code = err?.cause?.code;
      if (err?.message === "terminated" || code === "UND_ERR_SOCKET") {
        await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
};

// HTTP driver — avoids Node TLS socket issues with Neon pooler on Windows
const sql = neon(connectionString);

export const db = drizzle(sql, { schema });

// Keep a dummy export so older imports of `client` do not break.
// neon-http has no persistent client.
export const client = null as unknown as { end?: () => Promise<void> };