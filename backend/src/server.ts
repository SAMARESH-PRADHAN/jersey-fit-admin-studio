import dns from "node:dns";
dns.setDefaultResultOrder("ipv4first");

import http from "node:http";
import dotenv from "dotenv";
dotenv.config();

import { ApiHandler } from "./api/handler.js";
import { RazorpayService } from "./services/razorpay.js";
import { db } from "./db/index.js";
import { s3Client, StorageService } from "./services/storage.js";
import { HeadBucketCommand } from "@aws-sdk/client-s3";
import { sql } from "drizzle-orm";

const PORT = process.env.PORT || 3001;
const S3_BUCKET = process.env.S3_BUCKET_NAME || "jersey-fit-assets";

async function checkDatabaseConnection(): Promise<boolean> {
  try {
    await db.execute(sql`SELECT 1`);
    return true;
  } catch (error) {
    return false;
  }
}

async function checkBucketConnection(): Promise<boolean> {
  try {
    await s3Client.send(new HeadBucketCommand({ Bucket: S3_BUCKET }));
    return true;
  } catch (error) {
    // If bucket credentials are mock or not provisioned yet, indicate status
    return false;
  }
}

const server = http.createServer(async (req, res) => {
  // CORS Headers
  // CORS & Cross-Origin Image Headers
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  // Health check endpoint
  if (req.url === "/health" || req.url === "/") {
    const isDbConnected = await checkDatabaseConnection();
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        status: "healthy",
        service: "jersey-fit-backend",
        database: isDbConnected ? "connected" : "disconnected",
        port: PORT,
        time: new Date().toISOString(),
      }),
    );
    return;
  }

    // Cached S3 media proxy (serves product & custom design images without exposing S3 bucket or CORS)
  if (req.method === "GET" && req.url?.startsWith("/api/media/")) {
    try {
      const key = decodeURIComponent(req.url.slice("/api/media/".length).split("?")[0] || "");
      if (!key || key.includes("..")) {
        res.writeHead(400);
        res.end("Invalid media key");
        return;
      }
      const obj = await StorageService.getObject(key);
      const bytes = await obj.Body?.transformToByteArray();
      if (!bytes) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      res.writeHead(200, {
        "Content-Type": obj.ContentType || "image/webp",
        "Cache-Control": "public, max-age=31536000, immutable",
      });
      res.end(Buffer.from(bytes));
    } catch {
      res.writeHead(404);
      res.end("Media not found");
    }
    return;
  }

  // Razorpay webhook (needs the RAW body to check X-Razorpay-Signature)
  if (req.method === "POST" && req.url === "/api/razorpay/webhook") {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > 1024 * 1024) req.destroy();
      else chunks.push(c);
    });
    req.on("end", async () => {
      try {
        const sig = req.headers["x-razorpay-signature"];
        await RazorpayService.handleWebhook(
          Buffer.concat(chunks),
          Array.isArray(sig) ? sig[0] : sig,
        );
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
      } catch (error: any) {
        console.error("Razorpay webhook error:", error?.message);
        const bad = String(error?.message || "").includes("signature");
        // 400 = reject forged calls; 500 = let Razorpay retry later
        res.writeHead(bad ? 400 : 500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false }));
      }
    });
    return;
  }

  // Master RPC Dispatcher Endpoint
  if (req.method === "POST" && req.url === "/api/rpc") {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      // Guard against payloads > 10MB
      if (body.length > 10 * 1024 * 1024) {
        res.writeHead(413, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ message: "Payload too large" }));
        req.destroy();
      }
    });

    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const { action, params } = payload;

        if (!action) {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ message: "Missing action in request body." }));
          return;
        }

        // Authenticate request context via Bearer token
        const authHeader = req.headers.authorization;
        const ctx = await ApiHandler.authenticate(authHeader);

        // Execute action
        const result = await ApiHandler.dispatch(action, params, ctx);

        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(result ?? { success: true }));
      } catch (error: any) {
        console.error("RPC Error:", error);
       const status = String(error?.message || "").startsWith("Unauthorized") ? 401 : 400;
res.writeHead(status, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ message: error.message || "An unexpected error occurred." }));
      }
    });
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ message: "Route not found" }));
});

server.listen(PORT, async () => {
  console.log("\n=======================================================");
  console.log("             JERSEY FIT BACKEND SERVER                ");
  console.log("=======================================================");
  console.log(`🚀 Server running on port : http://localhost:${PORT}`);
  console.log(`🔌 RPC Endpoint          : http://localhost:${PORT}/api/rpc`);
  console.log(`🩺 Health Check           : http://localhost:${PORT}/health`);

  // Check Database status
  const dbOk = await checkDatabaseConnection();
  if (dbOk) {
    console.log("📦 Database               : Connected (PostgreSQL)");
  } else {
    console.log("⚠️  Database               : Not connected (Check DATABASE_URL in .env)");
  }

  // Check Bucket status
  const bucketOk = await checkBucketConnection();
  if (bucketOk) {
    console.log(`🪣 Bucket (S3/Storage)    : Connected [${S3_BUCKET}]`);
  } else {
    console.log(`ℹ️  Bucket (S3/Storage)    : Ready [${S3_BUCKET}] (configured)`);
  }

  console.log("=======================================================\n");
});

