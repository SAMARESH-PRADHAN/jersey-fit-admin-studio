// import { and, desc, eq, ilike, or, sql, count, sum } from "drizzle-orm";
// import { db } from "../db/index.js";
// import {
//   agents,
//   agentProductPrices,
//   agentCommissions,
//   agentPayouts,
// } from "../db/schema/agents.js";
// import { products } from "../db/schema/catalog.js";
// import { orders, orderItems } from "../db/schema/orders.js";
// import { AuthService } from "./auth.js";
// import type {
//   createAgentSchema,
//   updateAgentSchema,
//   updateAgentProductPriceSchema,
//   recordPayoutSchema,
// } from "../validators/agents.js";
// import type { z } from "zod";
// import crypto from "node:crypto";

// // ============================================================
// // HELPERS
// // ============================================================

// function generateAgentCode(): string {
//   // Example: AG-1001, AG-1002 ...
//   const num = Math.floor(1000 + Math.random() * 9000);
//   return `AG-${num}`;
// }

// function generateReferralToken(): string {
//   // Long random token for ?ref=
//   return crypto.randomBytes(24).toString("hex"); // 48 characters
// }

// function generateLoginCode(): string {
//   // 8 character alphanumeric login code (easy to share)
//   const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // removed confusing chars
//   let code = "";
//   for (let i = 0; i < 8; i++) {
//     code += chars[Math.floor(Math.random() * chars.length)];
//   }
//   return code;
// }

// // ============================================================
// // AGENT SERVICE
// // ============================================================

// export class AgentService {
//   // ----------------------------------------------------------
//   // CREATE AGENT (Admin)
//   // ----------------------------------------------------------
//   static async createAgent(input: z.infer<typeof createAgentSchema>) {
//     // Generate unique codes
//     let agentCode = generateAgentCode();
//     let referralToken = generateReferralToken();
//     let loginCode = generateLoginCode();

//     // Ensure uniqueness (simple retry)
//     for (let i = 0; i < 5; i++) {
//       const [existing] = await db
//         .select({ id: agents.id })
//         .from(agents)
//         .where(
//           or(
//             eq(agents.agentCode, agentCode),
//             eq(agents.referralToken, referralToken),
//           ),
//         )
//         .limit(1);

//       if (!existing) break;
//       agentCode = generateAgentCode();
//       referralToken = generateReferralToken();
//     }

//     const loginCodeHash = await AuthService.hashPassword(loginCode);

//     const [agent] = await db
//       .insert(agents)
//       .values({
//         agentCode,
//         referralToken,
//         loginCodeHash,
//         fullName: input.fullName,
//         phone: input.phone,
//         email: input.email.toLowerCase().trim(),
//         address: input.address ?? null,
//         joiningDate: input.joiningDate ? new Date(input.joiningDate) : new Date(),
//         status: input.status ?? "active",
//         panNumber: input.panNumber ?? null,
//         aadhaarLast4: input.aadhaarLast4 ?? null,
//         accountHolderName: input.accountHolderName ?? null,
//         bankAccountNumber: input.bankAccountNumber ?? null,
//         ifscCode: input.ifscCode ?? null,
//         bankName: input.bankName ?? null,
//         branchName: input.branchName ?? null,
//         upiQrUrl: input.upiQrUrl || null,
//       })
//       .returning();

//     // Return the plain login code ONLY once (never store it in plain text)
//     return {
//       agent,
//       loginCode, // show this to admin only once
//       referralLink: `?ref=${referralToken}`, // frontend will prepend domain
//     };
//   }

//   // ----------------------------------------------------------
//   // UPDATE AGENT (Admin)
//   // ----------------------------------------------------------
//   static async updateAgent(
//     agentId: string,
//     input: z.infer<typeof updateAgentSchema>,
//   ) {
//     const updateData: any = {
//       ...input,
//       updatedAt: new Date(),
//     };

//     // Convert joiningDate string → Date if provided
//     if (input.joiningDate) {
//       updateData.joiningDate = new Date(input.joiningDate);
//     }

//     // Normalize email
//     if (input.email) {
//       updateData.email = input.email.toLowerCase().trim();
//     }

//     // Remove undefined values so drizzle doesn't complain
//     Object.keys(updateData).forEach((key) => {
//       if (updateData[key] === undefined) {
//         delete updateData[key];
//       }
//     });

//     const [updated] = await db
//       .update(agents)
//       .set(updateData)
//       .where(eq(agents.id, agentId))
//       .returning();

//     if (!updated) throw new Error("Agent not found");
//     return updated;
//   }

//   // ----------------------------------------------------------
//   // ACTIVATE / DEACTIVATE
//   // ----------------------------------------------------------
//   static async setStatus(agentId: string, status: "active" | "inactive") {
//     const [updated] = await db
//       .update(agents)
//       .set({ status, updatedAt: new Date() })
//       .where(eq(agents.id, agentId))
//       .returning();

//     if (!updated) throw new Error("Agent not found");
//     return updated;
//   }

//   // ----------------------------------------------------------
//   // LIST AGENTS (Admin)
//   // ----------------------------------------------------------
//   static async listAgents(params: {
//     search?: string;
//     status?: "active" | "inactive";
//     page?: number;
//     limit?: number;
//   }) {
//     const page = params.page ?? 1;
//     const limit = params.limit ?? 20;
//     const offset = (page - 1) * limit;

//     const conditions = [];

//     if (params.status) {
//       conditions.push(eq(agents.status, params.status));
//     }

//     if (params.search) {
//       const q = `%${params.search}%`;
//       conditions.push(
//         or(
//           ilike(agents.fullName, q),
//           ilike(agents.agentCode, q),
//           ilike(agents.email, q),
//           ilike(agents.phone, q),
//         ),
//       );
//     }

//     const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

//     const [rows, totalResult] = await Promise.all([
//       db
//         .select()
//         .from(agents)
//         .where(whereClause)
//         .orderBy(desc(agents.createdAt))
//         .limit(limit)
//         .offset(offset),
//       db
//         .select({ count: count() })
//         .from(agents)
//         .where(whereClause),
//     ]);

//     return {
//       agents: rows,
//       total: totalResult[0]?.count ?? 0,
//       page,
//       limit,
//     };
//   }

//   // ----------------------------------------------------------
//   // GET SINGLE AGENT (Admin)
//   // ----------------------------------------------------------
//   static async getAgent(agentId: string) {
//     const [agent] = await db
//       .select()
//       .from(agents)
//       .where(eq(agents.id, agentId))
//       .limit(1);

//     if (!agent) throw new Error("Agent not found");
//     return agent;
//   }

//   // ----------------------------------------------------------
//   // AGENT LOGIN
//   // ----------------------------------------------------------
//   static async login(loginCode: string) {
//     // We need to find the agent by trying the hash (bcrypt is one-way)
//     // Better approach: store a short lookup key or use a different method.
//     // For now we will search active agents and verify one by one
//     // (acceptable for small number of agents; improve later with a lookup hash)

//     const allActive = await db
//       .select()
//       .from(agents)
//       .where(eq(agents.status, "active"));

//     for (const agent of allActive) {
//       const match = await AuthService.verifyPassword(loginCode, agent.loginCodeHash);
//       if (match) {
//         // Create a special agent token
//         const token = await AuthService.createToken({
//           userId: agent.id,
//           email: agent.email,
//           role: "agent" as any, // we will extend the type later
//           name: agent.fullName,
//         });

//         return {
//           token,
//           agent: {
//             id: agent.id,
//             agentCode: agent.agentCode,
//             fullName: agent.fullName,
//             email: agent.email,
//             phone: agent.phone,
//             referralToken: agent.referralToken,
//           },
//         };
//       }
//     }

//     throw new Error("Invalid login code");
//   }

//   // ----------------------------------------------------------
//   // GET AGENT PRODUCTS + PRICES
//   // ----------------------------------------------------------
//   static async getAgentProducts(agentId: string) {
//     // Get all active products
//     const allProducts = await db
//       .select()
//       .from(products)
//       .where(eq(products.active, true))
//       .orderBy(products.name);

//     // Get this agent's custom prices
//     const customPrices = await db
//       .select()
//       .from(agentProductPrices)
//       .where(eq(agentProductPrices.agentId, agentId));

//     const priceMap = new Map(
//       customPrices.map((p) => [p.productId, p.agentSellingPrice]),
//     );

//     return allProducts.map((product) => {
//       const agentPrice = priceMap.get(product.id) ?? product.price;
//       const maxAllowed = product.price + 100;

//       return {
//         ...product,
//         originalPrice: product.price,
//         agentSellingPrice: agentPrice,
//         maxAllowedPrice: maxAllowed,
//         hasCustomPrice: priceMap.has(product.id),
//         additionalMargin: agentPrice - product.price,
//       };
//     });
//   }

//   // ----------------------------------------------------------
//   // UPDATE AGENT PRODUCT PRICE
//   // ----------------------------------------------------------
//   static async updateProductPrice(
//     agentId: string,
//     input: z.infer<typeof updateAgentProductPriceSchema>,
//   ) {
//     // Get original product price
//     const [product] = await db
//       .select()
//       .from(products)
//       .where(eq(products.id, input.productId))
//       .limit(1);

//     if (!product || !product.active) {
//       throw new Error("Product not found or inactive");
//     }

//     const originalPrice = product.price;
//     const maxAllowed = originalPrice + 100;

//     if (input.agentSellingPrice < originalPrice) {
//       throw new Error(`Price cannot be lower than original price (₹${originalPrice})`);
//     }

//     if (input.agentSellingPrice > maxAllowed) {
//       throw new Error(`Price cannot exceed ₹${maxAllowed} (original + ₹100)`);
//     }

//     // Upsert
//     const [existing] = await db
//       .select()
//       .from(agentProductPrices)
//       .where(
//         and(
//           eq(agentProductPrices.agentId, agentId),
//           eq(agentProductPrices.productId, input.productId),
//         ),
//       )
//       .limit(1);

//     if (existing) {
//       const [updated] = await db
//         .update(agentProductPrices)
//         .set({
//           agentSellingPrice: input.agentSellingPrice,
//           updatedAt: new Date(),
//         })
//         .where(eq(agentProductPrices.id, existing.id))
//         .returning();
//       return updated;
//     } else {
//       const [created] = await db
//         .insert(agentProductPrices)
//         .values({
//           agentId,
//           productId: input.productId,
//           agentSellingPrice: input.agentSellingPrice,
//         })
//         .returning();
//       return created;
//     }
//   }

//   // ----------------------------------------------------------
//   // RESET PRODUCT PRICE (back to original)
//   // ----------------------------------------------------------
//   static async resetProductPrice(agentId: string, productId: string) {
//     await db
//       .delete(agentProductPrices)
//       .where(
//         and(
//           eq(agentProductPrices.agentId, agentId),
//           eq(agentProductPrices.productId, productId),
//         ),
//       );

//     return { success: true };
//   }

//   // ----------------------------------------------------------
//   // GET REFERRAL INFO
//   // ----------------------------------------------------------
//   static async getReferralInfo(agentId: string) {
//     const agent = await this.getAgent(agentId);
//     return {
//       referralToken: agent.referralToken,
//       agentCode: agent.agentCode,
//     };
//   }

//   // ----------------------------------------------------------
//   // VALIDATE REFERRAL TOKEN (used by storefront)
//   // ----------------------------------------------------------
//   static async validateReferralToken(token: string) {
//     const [agent] = await db
//       .select({
//         id: agents.id,
//         agentCode: agents.agentCode,
//         fullName: agents.fullName,
//         status: agents.status,
//         referralToken: agents.referralToken,
//       })
//       .from(agents)
//       .where(eq(agents.referralToken, token))
//       .limit(1);

//     if (!agent || agent.status !== "active") {
//       return null;
//     }

//     return agent;
//   }

//   // ----------------------------------------------------------
//   // GET AGENT SELLING PRICE FOR A PRODUCT (storefront)
//   // ----------------------------------------------------------
//   static async getAgentPrice(agentId: string, productId: string) {
//     const [custom] = await db
//       .select()
//       .from(agentProductPrices)
//       .where(
//         and(
//           eq(agentProductPrices.agentId, agentId),
//           eq(agentProductPrices.productId, productId),
//         ),
//       )
//       .limit(1);

//     if (custom) return custom.agentSellingPrice;

//     // fallback to original
//     const [product] = await db
//       .select({ price: products.price })
//       .from(products)
//       .where(eq(products.id, productId))
//       .limit(1);

//     return product?.price ?? null;
//   }
// }


import crypto from "node:crypto";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { db } from "../db/index.js";
import {
  agents,
  agentProductPrices,
  agentCommissions,
  agentPayouts,
} from "../db/schema/agents.js";
import { productImages, products } from "../db/schema/catalog.js";
import { orderItems, orders } from "../db/schema/orders.js";
import { AuthService } from "./auth.js";
import {
  adjustOrderCommissionSchema,
  agentLoginSchema,
  createAgentSchema,
  markCommissionsPayableSchema,
  recordPayoutSchema,
  resetAgentProductPriceSchema,
  updateAgentProductPriceSchema,
  updateAgentSchema,
} from "../validators/agents.js";

function generateAgentCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `AG-${num}`;
}

function generateReferralToken(): string {
  return crypto.randomBytes(24).toString("hex");
}

function generateLoginCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function sanitizeAgent(
  row: typeof agents.$inferSelect,
  opts?: { includeAdminSensitive?: boolean },
) {
  const decryptedPan = AuthService.decryptSensitive(row.panNumber);
  const decryptedAadhaar = AuthService.decryptSensitive(row.aadhaarNumber);
  const decryptedBank = AuthService.decryptSensitive(row.bankAccountNumber);
  const decryptedLoginCode = AuthService.decryptSensitive(row.loginCodeEncrypted);
  const last4Aadhaar = row.aadhaarLast4 || (decryptedAadhaar ? decryptedAadhaar.slice(-4) : null);

  const base = {
    id: row.id,
    agentCode: row.agentCode,
    referralToken: row.referralToken,
    fullName: row.fullName,
    phone: row.phone,
    email: row.email,
    address: row.address,
    joiningDate: row.joiningDate,
    status: row.status,
    panMasked: AuthService.maskValue(decryptedPan, 4),
    aadhaarMasked: last4Aadhaar ? `XXXX-XXXX-${last4Aadhaar}` : null,
    aadhaarLast4: last4Aadhaar,
    bankAccountMasked: AuthService.maskValue(decryptedBank, 4),
    accountHolderName: row.accountHolderName,
    ifscCode: row.ifscCode,
    bankName: row.bankName,
    branchName: row.branchName,
    upiQrUrl: row.upiQrUrl,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };

  if (opts?.includeAdminSensitive) {
    return {
      ...base,
      panNumber: decryptedPan,
      aadhaarNumber: decryptedAadhaar,
      bankAccountNumber: decryptedBank,
      loginCode: decryptedLoginCode,
    };
  }

  return base;
}

export class AgentService {
  // ----------------------------------------------------------
  // ACTIVE AGENT GUARD (called on every protected agent API)
  // ----------------------------------------------------------
  static async assertActiveAgent(agentId: string) {
    const [agent] = await db
      .select({ id: agents.id, status: agents.status })
      .from(agents)
      .where(eq(agents.id, agentId))
      .limit(1);

    if (!agent || agent.status !== "active") {
      throw new Error("Unauthorized: Agent account is inactive or not found.");
    }
    return agent;
  }

  // ----------------------------------------------------------
  // CREATE AGENT (Admin)
  // ----------------------------------------------------------
  static async createAgent(rawInput: unknown) {
    const input = createAgentSchema.parse(rawInput);

    let agentCode = generateAgentCode();
    let referralToken = generateReferralToken();
    const loginCode = generateLoginCode();

    for (let i = 0; i < 8; i++) {
      const [existing] = await db
        .select({ id: agents.id })
        .from(agents)
        .where(
          or(
            eq(agents.agentCode, agentCode),
            eq(agents.referralToken, referralToken),
          ),
        )
        .limit(1);

      if (!existing) break;
      agentCode = generateAgentCode();
      referralToken = generateReferralToken();
    }

    const loginCodeHash = await AuthService.hashPassword(loginCode);
    const loginCodeEncrypted = AuthService.encryptSensitive(loginCode);
const cleanAadhaar = input.aadhaarNumber?.replace(/\D/g, "") || null;
const derivedAadhaarLast4 = cleanAadhaar ? cleanAadhaar.slice(-4) : (input.aadhaarLast4 ?? null);

    const [agent] = await db
      .insert(agents)
      .values({
        agentCode,
        referralToken,
        loginCodeHash,
        loginCodeEncrypted,
        fullName: input.fullName.trim(),
        phone: input.phone.trim(),
        email: input.email.toLowerCase().trim(),
        address: input.address?.trim() || null,
        joiningDate: input.joiningDate ? new Date(input.joiningDate) : new Date(),
        status: input.status ?? "active",
        panNumber: AuthService.encryptSensitive(input.panNumber?.toUpperCase()),
      aadhaarLast4: derivedAadhaarLast4,
aadhaarNumber: AuthService.encryptSensitive(cleanAadhaar),
        accountHolderName: input.accountHolderName?.trim() || null,
        bankAccountNumber: AuthService.encryptSensitive(input.bankAccountNumber),
        ifscCode: input.ifscCode?.toUpperCase().trim() || null,
        bankName: input.bankName?.trim() || null,
        branchName: input.branchName?.trim() || null,
        upiQrUrl: input.upiQrUrl || null,
      })
      .returning();

    if (!agent) throw new Error("Failed to create agent");

    return {
      agent: sanitizeAgent(agent, { includeAdminSensitive: true }),
      loginCode, // shown once to admin
      referralLink: `?ref=${referralToken}`,
    };
  }

  // ----------------------------------------------------------
  // UPDATE AGENT (Admin)
  // ----------------------------------------------------------
  static async updateAgent(agentId: string, rawInput: unknown) {
    const input = updateAgentSchema.parse(rawInput);

    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (input.fullName !== undefined) updateData.fullName = input.fullName.trim();
    if (input.phone !== undefined) updateData.phone = input.phone.trim();
    if (input.email !== undefined) updateData.email = input.email.toLowerCase().trim();
    if (input.address !== undefined) updateData.address = input.address?.trim() || null;
    if (input.joiningDate) updateData.joiningDate = new Date(input.joiningDate);
    if (input.status !== undefined) updateData.status = input.status;
    if (input.panNumber !== undefined) {
      updateData.panNumber = AuthService.encryptSensitive(input.panNumber?.toUpperCase());
    }
    if (input.aadhaarLast4 !== undefined) updateData.aadhaarLast4 = input.aadhaarLast4 || null;
    if (input.aadhaarNumber !== undefined) {
  const cleanAadhaar = input.aadhaarNumber.replace(/\D/g, "");
  updateData.aadhaarNumber = AuthService.encryptSensitive(cleanAadhaar || null);
  updateData.aadhaarLast4 = cleanAadhaar ? cleanAadhaar.slice(-4) : null;
}
    if (input.accountHolderName !== undefined) {
      updateData.accountHolderName = input.accountHolderName?.trim() || null;
    }
    if (input.bankAccountNumber !== undefined) {
      updateData.bankAccountNumber = AuthService.encryptSensitive(input.bankAccountNumber);
    }
    if (input.ifscCode !== undefined) {
      updateData.ifscCode = input.ifscCode?.toUpperCase().trim() || null;
    }
    if (input.bankName !== undefined) updateData.bankName = input.bankName?.trim() || null;
    if (input.branchName !== undefined) updateData.branchName = input.branchName?.trim() || null;
    if (input.upiQrUrl !== undefined) updateData.upiQrUrl = input.upiQrUrl || null;

    const [updated] = await db
      .update(agents)
      .set(updateData)
      .where(eq(agents.id, agentId))
      .returning();

    if (!updated) throw new Error("Agent not found");
    return sanitizeAgent(updated, {includeAdminSensitive: true});
  }

  // ----------------------------------------------------------
  // REGENERATE AGENT LOGIN CODE (Admin)
  // ----------------------------------------------------------
  static async regenerateLoginCode(agentId: string) {
    const loginCode = generateLoginCode();
    const loginCodeHash = await AuthService.hashPassword(loginCode);
const loginCodeEncrypted = AuthService.encryptSensitive(loginCode);
    const [updated] = await db
      .update(agents)
      .set({ loginCodeHash, loginCodeEncrypted, updatedAt: new Date() })
      .where(eq(agents.id, agentId))
      .returning();

    if (!updated) throw new Error("Agent not found");
    return {
      agentId: updated.id,
      agentCode: updated.agentCode,
      loginCode,
    };
  }

  // ----------------------------------------------------------
  // ACTIVATE / DEACTIVATE
  // ----------------------------------------------------------
  static async setStatus(agentId: string, status: "active" | "inactive") {
    const [updated] = await db
      .update(agents)
      .set({ status, updatedAt: new Date() })
      .where(eq(agents.id, agentId))
      .returning();

    if (!updated) throw new Error("Agent not found");
    return sanitizeAgent(updated);
  }

  // ----------------------------------------------------------
  // LIST AGENTS + SUMMARY CARDS (Admin)
  // ----------------------------------------------------------
  static async listAgents(params?: {
    search?: string;
    status?: "active" | "inactive" | "all";
    joinedFrom?: string;
    joinedTo?: string;
    sortBy?: "createdAt" | "joiningDate" | "fullName";
    sortDir?: "asc" | "desc";
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(Math.max(1, params?.limit ?? 20), 100);
    const offset = (page - 1) * limit;

    const conditions = [];

    if (params?.status && params.status !== "all") {
      conditions.push(eq(agents.status, params.status));
    }
    if (params?.joinedFrom) {
      conditions.push(gte(agents.joiningDate, new Date(params.joinedFrom)));
    }
    if (params?.joinedTo) {
      const end = new Date(params.joinedTo);
      end.setHours(23, 59, 59, 999);
      conditions.push(lte(agents.joiningDate, end));
    }
    if (params?.search?.trim()) {
      const q = `%${params.search.trim()}%`;
      conditions.push(
        or(
          ilike(agents.fullName, q),
          ilike(agents.agentCode, q),
          ilike(agents.email, q),
          ilike(agents.phone, q),
        ),
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const orderCol =
      params?.sortBy === "joiningDate"
        ? agents.joiningDate
        : params?.sortBy === "fullName"
          ? agents.fullName
          : agents.createdAt;
    const orderExpr = params?.sortDir === "asc" ? asc(orderCol) : desc(orderCol);

    const [rows, totalResult, allAgentsStats, orderStats, commissionStats] = await Promise.all([
      db
        .select()
        .from(agents)
        .where(whereClause)
        .orderBy(orderExpr)
        .limit(limit)
        .offset(offset),
      db
        .select({ count: count() })
        .from(agents)
        .where(whereClause),
      db
        .select({
          status: agents.status,
          cnt: sql<number>`count(*)::int`,
        })
        .from(agents)
        .groupBy(agents.status),
      db
        .select({
          agentId: orders.agentId,
          totalOrders: sql<number>`count(*)::int`,
          totalSales: sql<number>`coalesce(sum(${orders.total}), 0)::int`,
        })
        .from(orders)
        .where(eq(orders.orderSource, "agent"))
        .groupBy(orders.agentId),
      db
        .select({
          agentId: agentCommissions.agentId,
          status: agentCommissions.status,
          totalComm: sql<number>`coalesce(sum(${agentCommissions.agentCommission}), 0)::int`,
        })
        .from(agentCommissions)
        .groupBy(agentCommissions.agentId, agentCommissions.status),
    ]);

    const orderMap = new Map<string, { totalOrders: number; totalSales: number }>();
    let totalAgentSales = 0;
    for (const r of orderStats) {
      if (r.agentId) {
        orderMap.set(r.agentId, { totalOrders: r.totalOrders, totalSales: r.totalSales });
      }
      totalAgentSales += r.totalSales;
    }

    const commByAgent = new Map<
      string,
      { total: number; pending: number; payable: number; paid: number }
    >();
    let globalTotalCommission = 0;
    let globalPendingCommission = 0;

    for (const c of commissionStats) {
      const entry = commByAgent.get(c.agentId) ?? { total: 0, pending: 0, payable: 0, paid: 0 };
      if (c.status !== "reversed") {
        entry.total += c.totalComm;
        globalTotalCommission += c.totalComm;
      }
      if (c.status === "pending") {
        entry.pending += c.totalComm;
        globalPendingCommission += c.totalComm;
      } else if (c.status === "payable") {
        entry.payable += c.totalComm;
        globalPendingCommission += c.totalComm;
      } else if (c.status === "paid") {
        entry.paid += c.totalComm;
      }
      commByAgent.set(c.agentId, entry);
    }

    let activeAgents = 0;
    let inactiveAgents = 0;
    for (const s of allAgentsStats) {
      if (s.status === "active") activeAgents = s.cnt;
      else if (s.status === "inactive") inactiveAgents = s.cnt;
    }

    return {
      agents: rows.map((row) => {
        const oStat = orderMap.get(row.id) ?? { totalOrders: 0, totalSales: 0 };
        const cStat = commByAgent.get(row.id) ?? { total: 0, pending: 0, payable: 0, paid: 0 };
        return {
          ...sanitizeAgent(row, { includeAdminSensitive: true }),
          totalOrders: oStat.totalOrders,
          totalSales: oStat.totalSales,
          totalCommission: cStat.total,
          pendingCommission: cStat.pending,
          payableCommission: cStat.payable,
          paidCommission: cStat.paid,
        };
      }),
      total: totalResult[0]?.count ?? 0,
      page,
      limit,
      summary: {
        totalAgents: activeAgents + inactiveAgents,
        activeAgents,
        inactiveAgents,
        totalAgentSales,
        totalAgentCommission: globalTotalCommission,
        pendingCommission: globalPendingCommission,
      },
    };
  }

  // ----------------------------------------------------------
  // GET SINGLE AGENT DETAILS + TABS (Admin)
  // ----------------------------------------------------------
  static async getAgent(agentId: string) {
    const [agent] = await db
      .select()
      .from(agents)
      .where(eq(agents.id, agentId))
      .limit(1);

    if (!agent) throw new Error("Agent not found");
    return sanitizeAgent(agent, {includeAdminSensitive: true});
  }

  static async getAgentDetail(agentId: string) {
    const [agent] = await db
      .select()
      .from(agents)
      .where(eq(agents.id, agentId))
      .limit(1);

    if (!agent) throw new Error("Agent not found");

    const [agentOrders, commissions, payouts, productsList] = await Promise.all([
      db
        .select()
        .from(orders)
        .where(eq(orders.agentId, agentId))
        .orderBy(desc(orders.createdAt)),
      db
        .select()
        .from(agentCommissions)
        .where(eq(agentCommissions.agentId, agentId))
        .orderBy(desc(agentCommissions.createdAt)),
      db
        .select()
        .from(agentPayouts)
        .where(eq(agentPayouts.agentId, agentId))
        .orderBy(desc(agentPayouts.payoutDate)),
      this.getAgentProducts(agentId),
    ]);

    const orderIds = agentOrders.map((o) => o.id);
    const items =
      orderIds.length > 0
        ? await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds))
        : [];

    const totalProductsSold = items.reduce((sum, i) => sum + i.quantity, 0);
    const totalSales = agentOrders.reduce((sum, o) => sum + o.total, 0);

    let totalCommissionEarned = 0;
    let pendingCommission = 0;
    let payableCommission = 0;
    let paidCommission = 0;

    for (const c of commissions) {
      if (c.status !== "reversed") totalCommissionEarned += c.agentCommission;
      if (c.status === "pending") pendingCommission += c.agentCommission;
      else if (c.status === "payable") payableCommission += c.agentCommission;
      else if (c.status === "paid") paidCommission += c.agentCommission;
    }

    return {
      agent: sanitizeAgent(agent, { includeAdminSensitive: true}),
      stats: {
        totalOrders: agentOrders.length,
        totalSales,
        totalProductsSold,
        totalCommissionEarned,
        pendingCommission,
        payableCommission,
        paidCommission,
      },
      products: productsList,
      orders: agentOrders,
      commissions,
      payouts,
    };
  }

  // ----------------------------------------------------------
  // AGENT LOGIN (Rate Limited, Active Only)
  // ----------------------------------------------------------
  static async login(rawLoginCode: string) {
    const { loginCode } = agentLoginSchema.parse({ loginCode: rawLoginCode });
    const cleanCode = loginCode.trim().toUpperCase();
    const rateKey = `agent-login:${cleanCode.slice(0, 4)}`;

    if (!AuthService.checkRateLimit(rateKey)) {
      throw new Error("Too many failed login attempts. Please try again after 15 minutes.");
    }

    const allActive = await db
      .select()
      .from(agents)
      .where(eq(agents.status, "active"));

    for (const agent of allActive) {
      const match = await AuthService.verifyPassword(cleanCode, agent.loginCodeHash);
      if (match) {
        AuthService.clearAttempts(rateKey);
        const token = await AuthService.createToken({
          userId: agent.id,
          email: agent.email,
          role: "agent",
          name: agent.fullName,
        });

        return {
          token,
          agent: sanitizeAgent(agent),
        };
      }
    }

    AuthService.recordFailedAttempt(rateKey);
    throw new Error("Invalid or inactive agent login code");
  }

  // ----------------------------------------------------------
  // AGENT PROFILE (Self)
  // ----------------------------------------------------------
  static async getAgentProfile(agentId: string) {
    const [agent] = await db
      .select()
      .from(agents)
      .where(eq(agents.id, agentId))
      .limit(1);

    if (!agent || agent.status !== "active") {
      throw new Error("Agent not found or inactive");
    }

    return sanitizeAgent(agent);
  }

  // ----------------------------------------------------------
  // AGENT DASHBOARD (Self — Real Aggregations)
  // ----------------------------------------------------------
  static async getAgentDashboard(agentId: string) {
    const [agent] = await db
      .select()
      .from(agents)
      .where(eq(agents.id, agentId))
      .limit(1);

    if (!agent) throw new Error("Agent not found");

    const [agentOrders, commissions] = await Promise.all([
      db
        .select()
        .from(orders)
        .where(eq(orders.agentId, agentId))
        .orderBy(desc(orders.createdAt)),
      db
        .select()
        .from(agentCommissions)
        .where(eq(agentCommissions.agentId, agentId)),
    ]);

    const orderIds = agentOrders.map((o) => o.id);
    const items =
      orderIds.length > 0
        ? await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds))
        : [];

    const totalProductsSold = items.reduce((sum, i) => sum + i.quantity, 0);
    const totalSales = agentOrders.reduce((sum, o) => sum + o.total, 0);

    let totalCommissionEarned = 0;
    let pendingCommission = 0;
    let payableCommission = 0;
    let paidCommission = 0;

    for (const c of commissions) {
      if (c.status !== "reversed") totalCommissionEarned += c.agentCommission;
      if (c.status === "pending") pendingCommission += c.agentCommission;
      else if (c.status === "payable") payableCommission += c.agentCommission;
      else if (c.status === "paid") paidCommission += c.agentCommission;
    }

    // Monthly performance (last 6 months)
    const now = new Date();
    const monthlyMap = new Map<string, { month: string; sales: number; commission: number; orders: number }>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleString("en-IN", { month: "short", year: "2-digit" });
      monthlyMap.set(key, { month: label, sales: 0, commission: 0, orders: 0 });
    }

    for (const o of agentOrders) {
      const d = new Date(o.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const bucket = monthlyMap.get(key);
      if (bucket) {
        bucket.sales += o.total;
        bucket.orders += 1;
      }
    }

    for (const c of commissions) {
      if (c.status === "reversed") continue;
      const d = new Date(c.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const bucket = monthlyMap.get(key);
      if (bucket) {
        bucket.commission += c.agentCommission;
      }
    }

    const statusCounts: Record<string, number> = {
      Placed: 0,
      Packed: 0,
      Shipped: 0,
      "Out for Delivery": 0,
      Delivered: 0,
    };
    for (const o of agentOrders) {
      statusCounts[o.status] = (statusCounts[o.status] ?? 0) + 1;
    }

    return {
      stats: {
        totalOrders: agentOrders.length,
        totalSales,
        totalProductsSold,
        totalCommissionEarned,
        pendingCommission,
        payableCommission,
        paidCommission,
      },
      monthlyPerformance: Array.from(monthlyMap.values()),
      statusDistribution: Object.entries(statusCounts).map(([name, value]) => ({ name, value })),
      recentOrders: agentOrders.slice(0, 10),
      referralInfo: {
        agentCode: agent.agentCode,
        referralToken: agent.referralToken,
      },
    };
  }

  // ----------------------------------------------------------
  // AGENT ORDERS (Self)
  // ----------------------------------------------------------
  static async getAgentOrders(agentId: string, params?: { status?: string; search?: string }) {
    const conditions = [eq(orders.agentId, agentId)];

    if (params?.status && params.status !== "all") {
      conditions.push(eq(orders.status, params.status as any));
    }
    if (params?.search?.trim()) {
      const q = `%${params.search.trim().toLowerCase()}%`;
      conditions.push(
        or(
          sql`LOWER(${orders.id}) LIKE ${q}`,
          sql`LOWER(${orders.customerName}) LIKE ${q}`,
        )!,
      );
    }

    const agentOrders = await db
      .select()
      .from(orders)
      .where(and(...conditions))
      .orderBy(desc(orders.createdAt));

    if (agentOrders.length === 0) return [];

    const orderIds = agentOrders.map((o) => o.id);
    const [items, comms] = await Promise.all([
      db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds)),
      db.select().from(agentCommissions).where(inArray(agentCommissions.orderId, orderIds)),
    ]);

    const itemsMap = new Map<string, typeof items>();
    for (const it of items) {
      if (!itemsMap.has(it.orderId)) itemsMap.set(it.orderId, []);
      itemsMap.get(it.orderId)!.push(it);
    }

    const commsMap = new Map<string, typeof comms>();
    for (const c of comms) {
      if (!commsMap.has(c.orderId)) commsMap.set(c.orderId, []);
      commsMap.get(c.orderId)!.push(c);
    }

    return agentOrders.map((o) => ({
      ...o,
      items: itemsMap.get(o.id) ?? [],
      commissions: commsMap.get(o.id) ?? [],
    }));
  }

  // ----------------------------------------------------------
  // AGENT EARNINGS & PAYOUTS (Self)
  // ----------------------------------------------------------
  static async getAgentEarnings(agentId: string) {
    const [commissions, payouts] = await Promise.all([
      db
        .select({
          id: agentCommissions.id,
          orderId: agentCommissions.orderId,
          orderItemId: agentCommissions.orderItemId,
          originalUnitPrice: agentCommissions.originalUnitPrice,
          agentUnitPrice: agentCommissions.agentUnitPrice,
          eligibleMarginPerUnit: agentCommissions.eligibleMarginPerUnit,
          quantity: agentCommissions.quantity,
          totalEligibleMargin: agentCommissions.totalEligibleMargin,
          agentCommission: agentCommissions.agentCommission,
          companyCommission: agentCommissions.companyCommission,
          status: agentCommissions.status,
          payoutId: agentCommissions.payoutId,
          note: agentCommissions.note,
          createdAt: agentCommissions.createdAt,
          productName: orderItems.productName,
          orderStatus: orders.status,
        })
        .from(agentCommissions)
        .leftJoin(orderItems, eq(agentCommissions.orderItemId, orderItems.id))
        .leftJoin(orders, eq(agentCommissions.orderId, orders.id))
        .where(eq(agentCommissions.agentId, agentId))
        .orderBy(desc(agentCommissions.createdAt)),
      db
        .select()
        .from(agentPayouts)
        .where(eq(agentPayouts.agentId, agentId))
        .orderBy(desc(agentPayouts.payoutDate)),
    ]);

    let totalCommissionEarned = 0;
    let pendingCommission = 0;
    let payableCommission = 0;
    let paidCommission = 0;

    for (const c of commissions) {
      if (c.status !== "reversed") totalCommissionEarned += c.agentCommission;
      if (c.status === "pending") pendingCommission += c.agentCommission;
      else if (c.status === "payable") payableCommission += c.agentCommission;
      else if (c.status === "paid") paidCommission += c.agentCommission;
    }

    return {
      summary: {
        totalCommissionEarned,
        pendingCommission,
        payableCommission,
        paidCommission,
      },
      commissions,
      payouts,
    };
  }

  // ----------------------------------------------------------
  // GET AGENT PRODUCTS + PRICES (Excludes ct1 custom-design)
  // ----------------------------------------------------------
  static async getAgentProducts(agentId: string) {
    const [allProducts, images, customPrices] = await Promise.all([
      db
        .select()
        .from(products)
        .where(
          and(
            eq(products.active, true),
            ne(products.id, "ct1"),
            ne(products.section, "Custom Your Design"),
          ),
        )
        .orderBy(products.name),
      db.select().from(productImages),
      db
        .select()
        .from(agentProductPrices)
        .where(eq(agentProductPrices.agentId, agentId)),
    ]);

    const imageMap = new Map<string, string[]>();
    for (const img of images.sort((a, b) => a.sortOrder - b.sortOrder)) {
      if (!imageMap.has(img.productId)) imageMap.set(img.productId, []);
      imageMap.get(img.productId)!.push(img.url);
    }

    const priceMap = new Map(
      customPrices.map((p) => [p.productId, p.agentSellingPrice]),
    );

    return allProducts.map((product) => {
      const agentPrice = priceMap.get(product.id) ?? product.price;
      const maxAllowed = product.price + 100;

      return {
        ...product,
        images: imageMap.get(product.id) ?? [],
        originalPrice: product.price,
        agentSellingPrice: agentPrice,
        maxAllowedPrice: maxAllowed,
        hasCustomPrice: priceMap.has(product.id),
        additionalMargin: agentPrice - product.price,
      };
    });
  }

  // ----------------------------------------------------------
  // UPDATE AGENT PRODUCT PRICE
  // ----------------------------------------------------------
  static async updateProductPrice(agentId: string, rawInput: unknown) {
    const input = updateAgentProductPriceSchema.parse(rawInput);

    const [product] = await db
      .select()
      .from(products)
      .where(eq(products.id, input.productId))
      .limit(1);

    if (
      !product ||
      !product.active ||
      product.id === "ct1" ||
      product.section === "Custom Your Design"
    ) {
      throw new Error("Product not found or not eligible for agent pricing");
    }

    const originalPrice = product.price;
    const maxAllowed = originalPrice + 100;

    if (input.agentSellingPrice < originalPrice) {
      throw new Error(`Price cannot be lower than original price (₹${originalPrice})`);
    }

    if (input.agentSellingPrice > maxAllowed) {
      throw new Error(`Price cannot exceed ₹${maxAllowed} (original + ₹100)`);
    }

    if (input.agentSellingPrice === originalPrice) {
      await this.resetProductPrice(agentId, input.productId);
      return {
        productId: input.productId,
        agentSellingPrice: originalPrice,
        hasCustomPrice: false,
      };
    }

    const [existing] = await db
      .select()
      .from(agentProductPrices)
      .where(
        and(
          eq(agentProductPrices.agentId, agentId),
          eq(agentProductPrices.productId, input.productId),
        ),
      )
      .limit(1);

    if (existing) {
      const [updated] = await db
        .update(agentProductPrices)
        .set({
          agentSellingPrice: input.agentSellingPrice,
          updatedAt: new Date(),
        })
        .where(eq(agentProductPrices.id, existing.id))
        .returning();
      return updated;
    } else {
      const [created] = await db
        .insert(agentProductPrices)
        .values({
          agentId,
          productId: input.productId,
          agentSellingPrice: input.agentSellingPrice,
        })
        .returning();
      return created;
    }
  }

  // ----------------------------------------------------------
  // RESET PRODUCT PRICE (back to original)
  // ----------------------------------------------------------
  static async resetProductPrice(agentId: string, productId: string) {
    const parsed = resetAgentProductPriceSchema.parse({ productId });
    await db
      .delete(agentProductPrices)
      .where(
        and(
          eq(agentProductPrices.agentId, agentId),
          eq(agentProductPrices.productId, parsed.productId),
        ),
      );

    return { success: true };
  }

  // ----------------------------------------------------------
  // GET REFERRAL INFO (Self)
  // ----------------------------------------------------------
  static async getReferralInfo(agentId: string) {
    const [agent] = await db
      .select({
        agentCode: agents.agentCode,
        referralToken: agents.referralToken,
      })
      .from(agents)
      .where(eq(agents.id, agentId))
      .limit(1);

    if (!agent) throw new Error("Agent not found");
    return agent;
  }

  // ----------------------------------------------------------
  // ADMIN: LIST ALL COMMISSIONS
  // ----------------------------------------------------------
  static async listCommissions(params?: {
    agentId?: string;
    orderId?: string;
    status?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(Math.max(1, params?.limit ?? 30), 100);
    const offset = (page - 1) * limit;

    const conditions = [];
    if (params?.agentId && params.agentId !== "all") {
      conditions.push(eq(agentCommissions.agentId, params.agentId));
    }
    if (params?.orderId?.trim()) {
      conditions.push(ilike(agentCommissions.orderId, `%${params.orderId.trim()}%`));
    }
    if (params?.status && params.status !== "all") {
      conditions.push(eq(agentCommissions.status, params.status as any));
    }
    if (params?.dateFrom) {
      conditions.push(gte(agentCommissions.createdAt, new Date(params.dateFrom)));
    }
    if (params?.dateTo) {
      const end = new Date(params.dateTo);
      end.setHours(23, 59, 59, 999);
      conditions.push(lte(agentCommissions.createdAt, end));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [rows, totalResult, statusSummary] = await Promise.all([
      db
        .select({
          id: agentCommissions.id,
          agentId: agentCommissions.agentId,
          agentCode: agents.agentCode,
          agentName: agents.fullName,
          upiQrUrl: agents.upiQrUrl,
          orderId: agentCommissions.orderId,
          orderItemId: agentCommissions.orderItemId,
          productName: orderItems.productName,
          orderStatus: orders.status,
          originalUnitPrice: agentCommissions.originalUnitPrice,
          agentUnitPrice: agentCommissions.agentUnitPrice,
          eligibleMarginPerUnit: agentCommissions.eligibleMarginPerUnit,
          quantity: agentCommissions.quantity,
          totalEligibleMargin: agentCommissions.totalEligibleMargin,
          agentCommission: agentCommissions.agentCommission,
          companyCommission: agentCommissions.companyCommission,
          status: agentCommissions.status,
          payoutId: agentCommissions.payoutId,
          note: agentCommissions.note,
          createdAt: agentCommissions.createdAt,
        })
        .from(agentCommissions)
        .leftJoin(agents, eq(agentCommissions.agentId, agents.id))
        .leftJoin(orderItems, eq(agentCommissions.orderItemId, orderItems.id))
        .leftJoin(orders, eq(agentCommissions.orderId, orders.id))
        .where(whereClause)
        .orderBy(desc(agentCommissions.createdAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ count: count() })
        .from(agentCommissions)
        .where(whereClause),
      db
        .select({
          status: agentCommissions.status,
          totalAgent: sql<number>`coalesce(sum(${agentCommissions.agentCommission}), 0)::int`,
          totalCompany: sql<number>`coalesce(sum(${agentCommissions.companyCommission}), 0)::int`,
        })
        .from(agentCommissions)
        .groupBy(agentCommissions.status),
    ]);

    const summary = { pending: 0, payable: 0, paid: 0, reversed: 0, companyTotal: 0 };
    for (const s of statusSummary) {
      summary[s.status] = s.totalAgent;
      if (s.status !== "reversed") summary.companyTotal += s.totalCompany;
    }

    return {
      commissions: rows,
      total: totalResult[0]?.count ?? 0,
      page,
      limit,
      summary,
    };
  }

  // ----------------------------------------------------------
  // ADMIN: MARK COMMISSIONS PAYABLE
  // ----------------------------------------------------------
  static async markCommissionsPayable(rawInput: unknown) {
    const { commissionIds } = markCommissionsPayableSchema.parse(rawInput);

    const updated = await db
      .update(agentCommissions)
      .set({ status: "payable", updatedAt: new Date() })
      .where(
        and(
          inArray(agentCommissions.id, commissionIds),
          eq(agentCommissions.status, "pending"),
        ),
      )
      .returning();

    return { updatedCount: updated.length };
  }

  // ----------------------------------------------------------
  // ADMIN: REVERSE OR PROPORTIONALLY ADJUST COMMISSION (Refunds/Cancellations)
  // ----------------------------------------------------------
  static async adjustOrderCommission(rawInput: unknown) {
    const input = adjustOrderCommissionSchema.parse(rawInput);

    const [order] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, input.orderId))
      .limit(1);

    if (!order) throw new Error(`Order not found: ${input.orderId}`);

    const comms = await db
      .select()
      .from(agentCommissions)
      .where(eq(agentCommissions.orderId, input.orderId));

    if (comms.length === 0) {
      return { adjustedCount: 0, message: "No agent commissions found for this order." };
    }

    const paidOnes = comms.filter((c) => c.status === "paid");
    if (paidOnes.length > 0) {
      throw new Error(
        "Some commissions for this order are already paid out. Handle payout reconciliation manually.",
      );
    }

    const now = new Date();

    if (input.mode === "full_reverse") {
      const updated = await db
        .update(agentCommissions)
        .set({
          status: "reversed",
          note: `Reversed: ${input.reason}`,
          updatedAt: now,
        })
        .where(
          and(
            eq(agentCommissions.orderId, input.orderId),
            ne(agentCommissions.status, "paid"),
          ),
        )
        .returning();

      await db
        .update(orders)
        .set({
          agentCommissionTotal: 0,
          companyCommissionTotal: 0,
          updatedAt: now,
        })
        .where(eq(orders.id, input.orderId));

      return { adjustedCount: updated.length, mode: "full_reverse" };
    }

    // Proportional partial refund adjustment
    if (!input.refundAmount || input.refundAmount > order.total) {
      throw new Error("Valid partial refundAmount (<= order total) is required.");
    }

    const keepRatio = Math.max(0, (order.total - input.refundAmount) / order.total);
    let newOrderAgentComm = 0;
    let newOrderCompanyComm = 0;

    for (const c of comms) {
      if (c.status === "reversed") continue;
      const newTotalMargin = Math.round(c.totalEligibleMargin * keepRatio);
      const newAgentComm = Math.round((newTotalMargin * 80) / 100);
      const newCompanyComm = newTotalMargin - newAgentComm;

      newOrderAgentComm += newAgentComm;
      newOrderCompanyComm += newCompanyComm;

      await db
        .update(agentCommissions)
        .set({
          totalEligibleMargin: newTotalMargin,
          agentCommission: newAgentComm,
          companyCommission: newCompanyComm,
          status: newTotalMargin === 0 ? "reversed" : c.status,
          note: `Partial refund ₹${input.refundAmount}: ${input.reason}`,
          updatedAt: now,
        })
        .where(eq(agentCommissions.id, c.id));
    }

    await db
      .update(orders)
      .set({
        agentCommissionTotal: newOrderAgentComm,
        companyCommissionTotal: newOrderCompanyComm,
        updatedAt: now,
      })
      .where(eq(orders.id, input.orderId));

    return {
      adjustedCount: comms.length,
      mode: "partial_refund",
      newAgentCommissionTotal: newOrderAgentComm,
      newCompanyCommissionTotal: newOrderCompanyComm,
    };
  }

  // ----------------------------------------------------------
  // ADMIN: RECORD MANUAL PAYOUT (Atomic / No Duplicate Payouts)
  // ----------------------------------------------------------
  static async recordPayout(rawInput: unknown, adminId?: string) {
    const input = recordPayoutSchema.parse(rawInput);

    const [agent] = await db
      .select({ id: agents.id })
      .from(agents)
      .where(eq(agents.id, input.agentId))
      .limit(1);
    if (!agent) throw new Error("Agent not found");

    // Fetch payable commissions (either specified list or all payable for this agent)
    const payableRows = await db
      .select()
      .from(agentCommissions)
      .where(
        and(
          eq(agentCommissions.agentId, input.agentId),
          eq(agentCommissions.status, "payable"),
          isNull(agentCommissions.payoutId),
          ...(input.commissionIds?.length
            ? [inArray(agentCommissions.id, input.commissionIds)]
            : []),
        ),
      )
      .orderBy(asc(agentCommissions.createdAt));

    if (payableRows.length === 0) {
      throw new Error("No payable commissions available for payout.");
    }

    const totalPayable = payableRows.reduce((s, r) => s + r.agentCommission, 0);
    if (input.commissionIds?.length && totalPayable !== input.amount) {
      throw new Error(
        `Payout amount (₹${input.amount}) must match selected payable commissions (₹${totalPayable}).`,
      );
    }
    if (!input.commissionIds?.length && input.amount !== totalPayable) {
      throw new Error(
        `Payout amount (₹${input.amount}) must match total payable balance (₹${totalPayable}), or select specific commission rows.`,
      );
    }

    const targetIds = payableRows.map((r) => r.id);

    const [payout] = await db
      .insert(agentPayouts)
      .values({
        agentId: input.agentId,
        amount: input.amount,
        paymentMethod: input.paymentMethod ?? "UPI",
        paymentReference: input.paymentReference?.trim() || null,
        payoutDate: new Date(input.payoutDate),
        notes: input.notes?.trim() || null,
        createdByAdminId: adminId ?? null,
      })
      .returning();

    if (!payout) throw new Error("Could not create payout record");

    const claimed = await db
      .update(agentCommissions)
      .set({
        status: "paid",
        payoutId: payout.id,
        updatedAt: new Date(),
      })
      .where(
        and(
          inArray(agentCommissions.id, targetIds),
          eq(agentCommissions.agentId, input.agentId),
          eq(agentCommissions.status, "payable"),
          isNull(agentCommissions.payoutId),
        ),
      )
      .returning({ id: agentCommissions.id });

    if (claimed.length !== targetIds.length) {
      // Compensating rollback if a concurrent payout claimed any row
      await db
        .update(agentCommissions)
        .set({ status: "payable", payoutId: null })
        .where(eq(agentCommissions.payoutId, payout.id));
      await db.delete(agentPayouts).where(eq(agentPayouts.id, payout.id));
      throw new Error("Commission status changed during payout. Please refresh and try again.");
    }

    return {
      payout,
      settledCount: claimed.length,
    };
  }

  // ----------------------------------------------------------
  // ADMIN: LIST PAYOUT HISTORY
  // ----------------------------------------------------------
  static async listPayouts(params?: { agentId?: string; page?: number; limit?: number }) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(Math.max(1, params?.limit ?? 30), 100);
    const offset = (page - 1) * limit;

    const whereClause =
      params?.agentId && params.agentId !== "all"
        ? eq(agentPayouts.agentId, params.agentId)
        : undefined;

    const [rows, totalResult] = await Promise.all([
      db
        .select({
          id: agentPayouts.id,
          agentId: agentPayouts.agentId,
          agentCode: agents.agentCode,
          agentName: agents.fullName,
          upiQrUrl: agents.upiQrUrl,
          amount: agentPayouts.amount,
          paymentMethod: agentPayouts.paymentMethod,
          paymentReference: agentPayouts.paymentReference,
          payoutDate: agentPayouts.payoutDate,
          notes: agentPayouts.notes,
          createdByAdminId: agentPayouts.createdByAdminId,
          createdAt: agentPayouts.createdAt,
        })
        .from(agentPayouts)
        .leftJoin(agents, eq(agentPayouts.agentId, agents.id))
        .where(whereClause)
        .orderBy(desc(agentPayouts.payoutDate))
        .limit(limit)
        .offset(offset),
      db.select({ count: count() }).from(agentPayouts).where(whereClause),
    ]);

    return {
      payouts: rows,
      total: totalResult[0]?.count ?? 0,
      page,
      limit,
    };
  }

  // ----------------------------------------------------------
  // STOREFRONT: RESOLVE REFERRAL TOKEN + ALL PRODUCT PRICES
  // ----------------------------------------------------------
  static async resolveReferral(token: string) {
    const clean = token?.trim();
    if (!clean) return { valid: false, agent: null, prices: {} as Record<string, number> };

    const [agent] = await db
      .select({
        id: agents.id,
        agentCode: agents.agentCode,
        fullName: agents.fullName,
        status: agents.status,
        referralToken: agents.referralToken,
      })
      .from(agents)
      .where(eq(agents.referralToken, clean))
      .limit(1);

    if (!agent || agent.status !== "active") {
      return { valid: false, agent: null, prices: {} as Record<string, number> };
    }

    const customRows = await db
      .select({
        productId: agentProductPrices.productId,
        agentSellingPrice: agentProductPrices.agentSellingPrice,
        originalPrice: products.price,
      })
      .from(agentProductPrices)
      .innerJoin(products, eq(agentProductPrices.productId, products.id))
      .where(
        and(
          eq(agentProductPrices.agentId, agent.id),
          eq(products.active, true),
        ),
      );

    const prices: Record<string, number> = {};
    for (const row of customRows) {
      if (
        row.agentSellingPrice >= row.originalPrice &&
        row.agentSellingPrice <= row.originalPrice + 100
      ) {
        prices[row.productId] = row.agentSellingPrice;
      }
    }

    return {
      valid: true,
      agent: {
        id: agent.id,
        agentCode: agent.agentCode,
        fullName: agent.fullName,
        referralToken: agent.referralToken,
      },
      prices,
    };
  }

  static async validateReferralToken(token: string) {
    const res = await this.resolveReferral(token);
    return res.valid ? res.agent : null;
  }

  static async getAgentPrice(agentId: string, productId: string) {
    const [agent] = await db
      .select({ status: agents.status })
      .from(agents)
      .where(eq(agents.id, agentId))
      .limit(1);

    if (!agent || agent.status !== "active") return null;

    const [custom] = await db
      .select()
      .from(agentProductPrices)
      .where(
        and(
          eq(agentProductPrices.agentId, agentId),
          eq(agentProductPrices.productId, productId),
        ),
      )
      .limit(1);

    const [product] = await db
      .select({ price: products.price })
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);

    if (!product) return null;
    if (
      custom &&
      custom.agentSellingPrice >= product.price &&
      custom.agentSellingPrice <= product.price + 100
    ) {
      return custom.agentSellingPrice;
    }

    return product.price;
  }
}