import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
  index,
} from "drizzle-orm/pg-core";
import { customers } from "./customers.js";
import { productFamilyEnum, products } from "./catalog.js";
import { agents } from "./agents.js";

export type OrderStatus =
  | "Placed"
  | "Packed"
  | "Shipped"
  | "Out for Delivery"
  | "Delivered";

export const orderStatusEnum = pgEnum("order_status", [
  "Placed",
  "Packed",
  "Shipped",
  "Out for Delivery",
  "Delivered",
]);

export const paymentMethodEnum = pgEnum("payment_method", [
  "UPI",
  "Card",
  "Net Banking",
  "COD",
]);

export const payModeEnum = pgEnum("pay_mode", ["full", "advance"]);

export interface OrderAddress {
  line: string;
  city: string;
  state: string;
  pincode: string;
  company?: string;
  gstin?: string;
}

export const orders = pgTable("orders", {
  id: varchar("id", { length: 50 }).primaryKey(),
  userId: varchar("user_id", { length: 100 })
    .notNull()
    .references(() => customers.id),
  customerName: varchar("customer_name", { length: 255 }).notNull(),
  customerEmail: varchar("customer_email", { length: 255 }).notNull(),
  customerPhone: varchar("customer_phone", { length: 50 }).notNull(),
  address: jsonb("address").$type<OrderAddress>().notNull(),
  paymentMethod: paymentMethodEnum("payment_method").notNull(),
  payMode: payModeEnum("pay_mode").notNull(),
  amountPaid: integer("amount_paid").notNull(),
  balancePaid: integer("balance_paid").notNull(),
  subtotal: integer("subtotal").notNull(),
  discount: integer("discount").default(0).notNull(),
  coupon: varchar("coupon", { length: 50 }),
  gst: integer("gst").notNull(),
  total: integer("total").notNull(),
  status: orderStatusEnum("status").notNull().default("Placed"),
  statusIndex: integer("status_index").notNull().default(0),
   demo: boolean("demo").default(false).notNull(),

  // ========== AGENT / REFERRAL FIELDS (NEW) ==========
  agentId: uuid("agent_id").references(() => agents.id, { onDelete: "set null" }),
  referralTokenSnapshot: varchar("referral_token_snapshot", { length: 64 }),
  orderSource: varchar("order_source", { length: 20 }).default("normal").notNull(), // "normal" | "agent"
  agentCommissionTotal: integer("agent_commission_total").default(0).notNull(),
  companyCommissionTotal: integer("company_commission_total").default(0).notNull(),
  // ==================================================

  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
},(t) => [
    index("orders_customer_email_idx").on(t.customerEmail),
    index("orders_user_id_idx").on(t.userId),
    index("orders_created_at_idx").on(t.createdAt),
    index("orders_updated_at_idx").on(t.updatedAt),
    index("orders_status_idx").on(t.status),
    index("orders_agent_id_idx").on(t.agentId),           // ← ADD THIS
    index("orders_order_source_idx").on(t.orderSource),
  ],);

export const orderItems = pgTable("order_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  orderId: varchar("order_id", { length: 50 })
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  productId: varchar("product_id", { length: 100 })
    .references(() => products.id, { onDelete: "set null" }),
  productName: varchar("product_name", { length: 255 }).notNull(),
  family: productFamilyEnum("family").notNull(),
  section: varchar("section", { length: 100 }).notNull(),
  category: varchar("category", { length: 100 }).notNull(),
  subCategory: varchar("sub_category", { length: 100 }),
  quantity: integer("quantity").notNull(),
  unitPrice: integer("unit_price").notNull(),
  size: varchar("size", { length: 20 }).notNull(),
  printType: varchar("print_type", { length: 100 }),
  addOns: jsonb("add_ons").$type<string[]>(),
  logoFileUrl: text("logo_file_url"),
  rosterFileUrl: text("roster_file_url"),
  rosterFileName: varchar("roster_file_name", { length: 255 }),
  names: jsonb("names").$type<string[]>(),
  numbers: jsonb("numbers").$type<string[]>(),
  // Per-size breakdown: qty + names/numbers for each size (production clarity)
  sizeBreakdown: jsonb("size_breakdown").$type<
    { size: string; qty: number; names?: string[]; numbers?: string[] }[]
  >(),
   note: text("note"),
  discountPct: numeric("discount_pct", { precision: 5, scale: 2 }).default("0").notNull(),

  // ========== AGENT PRICE SNAPSHOT (NEW) ==========
  originalUnitPrice: integer("original_unit_price"),      // original Jersey Fit price at order time
  agentUnitPrice: integer("agent_unit_price"),            // price the customer actually paid
  eligibleMarginPerUnit: integer("eligible_margin_per_unit"), // agentUnitPrice - originalUnitPrice
  agentCommissionPerUnit: integer("agent_commission_per_unit"),
  companyCommissionPerUnit: integer("company_commission_per_unit"),
  // ================================================

  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
},
(t) => [index("order_items_order_id_idx").on(t.orderId)],);

export const orderStatusHistory = pgTable("order_status_history", {
  id: uuid("id").defaultRandom().primaryKey(),
  orderId: varchar("order_id", { length: 50 })
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  status: orderStatusEnum("status").notNull(),
  date: timestamp("date", { withTimezone: true }).defaultNow().notNull(),
  note: text("note"),
},
(t) => [index("order_status_history_order_id_idx").on(t.orderId)],);
