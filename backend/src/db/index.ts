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
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(input, {
        ...init,
        signal: init?.signal ?? AbortSignal.timeout(30_000),
      });

      // Download the full response body inside try/catch so mid-stream
      // socket drops (TypeError: terminated / UND_ERR_SOCKET) are caught and retried.
      const body = await res.arrayBuffer();
      const headers = new Headers(res.headers);
      headers.delete("content-encoding");
      headers.delete("content-length");

      return new Response(body, {
        status: res.status,
        statusText: res.statusText,
        headers,
      });
    } catch (err: any) {
      lastErr = err;
      const code = err?.cause?.code;
      const msg = String(err?.message || "").toLowerCase();
      const isTransient =
        msg.includes("terminated") ||
        msg.includes("fetch failed") ||
        code === "UND_ERR_SOCKET" ||
        code === "ECONNRESET" ||
        code === "ETIMEDOUT" ||
        err?.name === "TimeoutError";

      if (isTransient && attempt < 3) {
        await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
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