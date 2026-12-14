import { index, integer, jsonb, pgEnum, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { orders } from "./orders.js";

/**
 * One row per Razorpay order we create.
 *
 * - purpose "order":   checkout payment. `payload` holds the validated checkout input;
 *                      the real shop order is created only AFTER the payment is verified.
 * - purpose "balance": remaining 50% of an advance order. `orderId` points at the shop order.
 *
 * `status` moves created -> processing -> paid (or failed). The created -> processing step is a
 * single conditional UPDATE, so the browser callback and the webhook can never both fulfil it.
 */
export const razorpayPurposeEnum = pgEnum("razorpay_purpose", ["order", "balance"]);
export const razorpayStatusEnum = pgEnum("razorpay_status", [
  "created",
  "processing",
  "paid",
  "failed",
]);

export const razorpayCheckouts = pgTable(
  "razorpay_checkouts",
  {
    // Razorpay order id, e.g. "order_PQ1abc..."
    id: varchar("id", { length: 64 }).primaryKey(),
    purpose: razorpayPurposeEnum("purpose").notNull(),
    status: razorpayStatusEnum("status").notNull().default("created"),
    // Amount in paise, exactly as sent to Razorpay
    amountPaise: integer("amount_paise").notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("INR"),
    customerEmail: varchar("customer_email", { length: 255 }).notNull(),
    payload: jsonb("payload"),
    orderId: varchar("order_id", { length: 50 }).references(() => orders.id, {
      onDelete: "set null",
    }),
    razorpayPaymentId: varchar("razorpay_payment_id", { length: 64 }).unique(),
    paymentMethod: varchar("payment_method", { length: 30 }),
    failureReason: text("failure_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
  },
  (t) => [
    index("razorpay_checkouts_order_id_idx").on(t.orderId),
    index("razorpay_checkouts_status_idx").on(t.status),
  ],
);