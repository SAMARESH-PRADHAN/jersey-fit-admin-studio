import dotenv from "dotenv";
dotenv.config();

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema/index.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is missing in backend/.env");
}

// HTTP driver — avoids Node TLS socket issues with Neon pooler on Windows
const sql = neon(connectionString);

export const db = drizzle(sql, { schema });

// Keep a dummy export so older imports of `client` do not break.
// neon-http has no persistent client.
export const client = null as unknown as { end?: () => Promise<void> };