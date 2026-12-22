import {
  boolean,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { products } from "./catalog.js";
import { orders, orderItems } from "./orders.js";
import { adminUsers } from "./auth.js";

// ============================================================
// ENUMS
// ============================================================

export const agentStatusEnum = pgEnum("agent_status", ["active", "inactive"]);

export const commissionStatusEnum = pgEnum("commission_status", [
  "pending",   // Order placed, payment not yet final / not yet eligible
  "payable",   // Eligible for payout (e.g. after delivery + return window)
  "paid",      // Admin has paid the agent
  "reversed",  // Order cancelled / fully refunded
]);

// ============================================================
// AGENTS TABLE
// ============================================================

export const agents = pgTable(
  "agents",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    // Public identifiers
    agentCode: varchar("agent_code", { length: 20 }).notNull().unique(), // e.g. AG-1001
    referralToken: varchar("referral_token", { length: 64 }).notNull().unique(), // long random string for ?ref=

    // Login
    loginCodeHash: varchar("login_code_hash", { length: 255 }).notNull(), // hashed login code
    loginCodeEncrypted: text("login_code_encrypted"),

    // Personal
    fullName: varchar("full_name", { length: 255 }).notNull(),
    phone: varchar("phone", { length: 20 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    address: text("address"),

    joiningDate: timestamp("joining_date", { withTimezone: true }).defaultNow().notNull(),
    status: agentStatusEnum("status").default("active").notNull(),

   
     // Identity (encrypted at rest)
 panNumber: text("pan_number"),
 aadhaarLast4: varchar("aadhaar_last4", { length: 4 }),
aadhaarNumber: text("aadhaar_number"),
 // Bank details (account number encrypted at rest)
 accountHolderName: varchar("account_holder_name", { length: 255 }),
 bankAccountNumber: text("bank_account_number"),
    ifscCode: varchar("ifsc_code", { length: 20 }),
    bankName: varchar("bank_name", { length: 255 }),
    branchName: varchar("branch_name", { length: 255 }),

    // UPI QR
    upiQrUrl: text("upi_qr_url"),

    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("agents_agent_code_idx").on(t.agentCode),
    uniqueIndex("agents_referral_token_idx").on(t.referralToken),
    index("agents_status_idx").on(t.status),
    index("agents_email_idx").on(t.email),
    index("agents_phone_idx").on(t.phone),
  ],
);

// ============================================================
// AGENT PRODUCT PRICES
// ============================================================

export const agentProductPrices = pgTable(
  "agent_product_prices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    productId: varchar("product_id", { length: 100 })
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),

    // Agent can only increase original price by max ₹100
    agentSellingPrice: integer("agent_selling_price").notNull(), // whole rupees

    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("agent_product_unique_idx").on(t.agentId, t.productId),
    index("agent_product_prices_agent_id_idx").on(t.agentId),
  ],
);


// // ============================================================
// // AGENT PAYOUTS (manual payouts recorded by admin)
// // ============================================================

// export const agentPayouts = pgTable(
//   "agent_payouts",
//   {
//     id: uuid("id").defaultRandom().primaryKey(),
//     agentId: uuid("agent_id")
//       .notNull()
//       .references(() => agents.id),

//     amount: integer("amount").notNull(), // whole rupees
//     paymentMethod: varchar("payment_method", { length: 50 }), // UPI / Bank Transfer / etc.
//     paymentReference: varchar("payment_reference", { length: 100 }), // UTR / transaction id
//     payoutDate: timestamp("payout_date", { withTimezone: true }).notNull(),
//     notes: text("notes"),

//     createdByAdminId: uuid("created_by_admin_id").references(() => adminUsers.id),
//     createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
//   },
//   (t) => [
//     index("agent_payouts_agent_id_idx").on(t.agentId),
//   ],
// );

// // ============================================================
// // AGENT COMMISSIONS (one row per order item)
// // ============================================================

// export const agentCommissions = pgTable(
//   "agent_commissions",
//   {
//     id: uuid("id").defaultRandom().primaryKey(),

//     agentId: uuid("agent_id")
//       .notNull()
//       .references(() => agents.id),
//     orderId: varchar("order_id", { length: 50 })
//       .notNull()
//       .references(() => orders.id, { onDelete: "cascade" }),
//     orderItemId: uuid("order_item_id")
//       .notNull()
//       .references(() => orderItems.id, { onDelete: "cascade" }),

//     // Snapshot at the time of order (never recalculate later)
//     originalUnitPrice: integer("original_unit_price").notNull(),
//     agentUnitPrice: integer("agent_unit_price").notNull(),
//     eligibleMarginPerUnit: integer("eligible_margin_per_unit").notNull(), // agent - original
//     quantity: integer("quantity").notNull(),

//     totalEligibleMargin: integer("total_eligible_margin").notNull(),
//     agentCommission: integer("agent_commission").notNull(),     // 80%
//     companyCommission: integer("company_commission").notNull(), // 20%

//     status: commissionStatusEnum("status").default("pending").notNull(),

//     createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
//     updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
//   },
//   (t) => [
//     index("agent_commissions_agent_id_idx").on(t.agentId),
//     index("agent_commissions_order_id_idx").on(t.orderId),
//     index("agent_commissions_status_idx").on(t.status),
//   ],
// );



// ============================================================ // AGENT PAYOUTS (manual payouts recorded by admin) // ============================================================

export const agentPayouts = pgTable( "agent_payouts", { id: uuid("id").defaultRandom().primaryKey(), agentId: uuid("agent_id") .notNull() .references(() => agents.id),

amount: integer("amount").notNull(), // whole rupees
  paymentMethod: varchar("payment_method", { length: 50 }), // UPI / Bank Transfer / etc.
  paymentReference: varchar("payment_reference", { length: 100 }), // UTR / transaction id
  payoutDate: timestamp("payout_date", { withTimezone: true }).notNull(),
  notes: text("notes"),
  
  createdByAdminId: uuid("created_by_admin_id").references(() => adminUsers.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),

}, (t) => [ index("agent_payouts_agent_id_idx").on(t.agentId), ], );

// ============================================================ // AGENT COMMISSIONS (one row per order item) // ============================================================

export const agentCommissions = pgTable( "agent_commissions", { id: uuid("id").defaultRandom().primaryKey(),

agentId: uuid("agent_id")
    .notNull()
    .references(() => agents.id),
  orderId: varchar("order_id", { length: 50 })
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  orderItemId: uuid("order_item_id")
    .notNull()
    .references(() => orderItems.id, { onDelete: "cascade" }),
  
  // Snapshot at the time of order (never recalculate later)
  originalUnitPrice: integer("original_unit_price").notNull(),
  agentUnitPrice: integer("agent_unit_price").notNull(),
  eligibleMarginPerUnit: integer("eligible_margin_per_unit").notNull(), // agent - original
  quantity: integer("quantity").notNull(),
  
  totalEligibleMargin: integer("total_eligible_margin").notNull(),
  agentCommission: integer("agent_commission").notNull(),     // 80%
  companyCommission: integer("company_commission").notNull(), // 20%
  
  status: commissionStatusEnum("status").default("pending").notNull(),
  payoutId: uuid("payout_id").references(() => agentPayouts.id, { onDelete: "set null" }),
  note: text("note"),
  
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),

}, (t) => [ uniqueIndex("agent_commissions_order_item_unique_idx").on(t.orderItemId), index("agent_commissions_agent_id_idx").on(t.agentId), index("agent_commissions_order_id_idx").on(t.orderId), index("agent_commissions_status_idx").on(t.status), index("agent_commissions_payout_id_idx").on(t.payoutId), ], );