import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { orders } from "../db/schema/orders.js";
import { razorpayCheckouts } from "../db/schema/razorpay.js";
import { createOrderInputSchema, razorpayVerifySchema } from "../validators/index.js";
import { OrderService } from "./orders.js";
import { PricingEngine, type CartPricingBreakdown } from "./pricing.js";
import type { z } from "zod";

/**
 * Razorpay integration (online payment only: UPI, Card, Net Banking).
 *
 * Security rules this file enforces:
 *  1. The amount is always computed on the server (PricingEngine / DB), never taken from the browser.
 *  2. A shop order is created only after Razorpay confirms the payment is captured.
 *  3. The browser's signature is checked with HMAC-SHA256 (key secret), the webhook's with the
 *     webhook secret, both with a constant-time compare.
 *  4. The payment is re-fetched from Razorpay and its order id, amount, currency, status and method
 *     must match. EMI / Pay Later / Cardless EMI / wallets are refunded automatically.
 *  5. Fulfilment is idempotent: the browser callback and the webhook can both arrive, only one wins.
 */

const API = "https://api.razorpay.com/v1";

// Razorpay payment.method values we accept, mapped to our payment_method enum.
const ALLOWED_METHODS: Record<string, "UPI" | "Card" | "Net Banking"> = {
  upi: "UPI",
  card: "Card",
  netbanking: "Net Banking",
};

type CheckoutInput = z.infer<typeof createOrderInputSchema>;

interface RazorpayPayment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  method: string;
}

function keys() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new Error("Online payments are not configured. Please try again later.");
  }
  return { keyId, keySecret };
}

async function rzp<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const { keyId, keySecret } = keys();
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("Razorpay API error", path, res.status, json?.error?.description);
    throw new Error("Payment gateway error. Please try again.");
  }
  return json as T;
}

function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function hmac(secret: string, data: string | Buffer): string {
  return crypto.createHmac("sha256", secret).update(data).digest("hex");
}

export class RazorpayService {
  /** Public key id for the storefront (never the secret). */
  static publicKeyId() {
    return keys().keyId;
  }

  /**
   * Step 1 of checkout: price the cart on the server and open a Razorpay order.
   * Nothing is written to the orders table yet.
   */
  static async createCheckout(rawInput: unknown) {
    const input = createOrderInputSchema.parse(rawInput);
    const breakdown = await PricingEngine.priceCart(
      input.cart,
      input.couponCode,
      input.referralToken,
    );

    const hasReadymade = breakdown.items.some((i) => i.family === "readymade");
    if (hasReadymade && input.payMode === "advance") {
      throw new Error(
        "Readymade items require full payment. Advance payment is available only for customisable items.",
      );
    }
    const payNow = input.payMode === "advance" ? Math.round(breakdown.total / 2) : breakdown.total;
    if (payNow <= 0) throw new Error("Order total must be greater than zero.");

    const amountPaise = payNow * 100;
    const email = input.customer.email.toLowerCase().trim();

    const rzpOrder = await rzp<{ id: string; amount: number; currency: string }>("POST", "/orders", {
      amount: amountPaise,
      currency: "INR",
      receipt: `chk_${Date.now()}`,
      notes: { purpose: "order", email, payMode: input.payMode },
    });

    await db.insert(razorpayCheckouts).values({
      id: rzpOrder.id,
      purpose: "order",
      amountPaise,
      currency: "INR",
      customerEmail: email,
      // Keep the exact server-side breakdown so the order is saved at the price that was paid.
      payload: { input, breakdown },
    });

    return {
      keyId: RazorpayService.publicKeyId(),
      razorpayOrderId: rzpOrder.id,
      amount: amountPaise,
      currency: "INR",
      prefill: { name: input.customer.name, email, contact: input.customer.phone },
    };
  }

  /** Opens a Razorpay order for the remaining 50% of an advance order. */
  static async createBalanceCheckout(params: { orderId?: string; email?: string }) {
    if (!params?.orderId || !params?.email) throw new Error("orderId and email are required");
    const email = params.email.toLowerCase().trim();

    const [order] = await db.select().from(orders).where(eq(orders.id, params.orderId)).limit(1);
    if (!order || order.customerEmail.toLowerCase() !== email) throw new Error("Order not found.");
    if (order.balancePaid <= 0) throw new Error(`Order ${order.id} has no pending balance.`);

    const amountPaise = order.balancePaid * 100;
    const rzpOrder = await rzp<{ id: string }>("POST", "/orders", {
      amount: amountPaise,
      currency: "INR",
      receipt: `bal_${order.id}`.slice(0, 40),
      notes: { purpose: "balance", orderId: order.id, email },
    });

    await db.insert(razorpayCheckouts).values({
      id: rzpOrder.id,
      purpose: "balance",
      amountPaise,
      currency: "INR",
      customerEmail: email,
      orderId: order.id,
    });

    return {
      keyId: RazorpayService.publicKeyId(),
      razorpayOrderId: rzpOrder.id,
      amount: amountPaise,
      currency: "INR",
      prefill: { name: order.customerName, email, contact: order.customerPhone },
    };
  }

  /** Step 2: the browser sends back what Razorpay Checkout gave it. */
  static async verifyFromClient(rawParams: unknown) {
    const p = razorpayVerifySchema.parse(rawParams);
    const expected = hmac(keys().keySecret, `${p.razorpay_order_id}|${p.razorpay_payment_id}`);
    if (!safeEqualHex(expected, p.razorpay_signature)) {
      throw new Error("Payment verification failed.");
    }
    return RazorpayService.fulfil(p.razorpay_order_id, p.razorpay_payment_id);
  }

  /** Webhook: backup path if the customer closes the tab before step 2 completes. */
  static async handleWebhook(rawBody: Buffer, signature: string | undefined) {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) throw new Error("Webhook secret not configured");
    if (!signature || !safeEqualHex(hmac(secret, rawBody), signature)) {
      throw new Error("Invalid webhook signature");
    }
    const event = JSON.parse(rawBody.toString("utf8"));
    const payment = event?.payload?.payment?.entity;
    if (
      (event?.event === "payment.captured" || event?.event === "order.paid") &&
      payment?.order_id &&
      payment?.id
    ) {
      const [row] = await db
        .select({ id: razorpayCheckouts.id })
        .from(razorpayCheckouts)
        .where(eq(razorpayCheckouts.id, payment.order_id))
        .limit(1);
      if (row) await RazorpayService.fulfil(payment.order_id, payment.id);
    }
    return { ok: true };
  }

  /**
   * Turns a verified payment into a shop order (or settles a balance). Safe to call many times.
   */
  static async fulfil(razorpayOrderId: string, razorpayPaymentId: string) {
    const [row] = await db
      .select()
      .from(razorpayCheckouts)
      .where(eq(razorpayCheckouts.id, razorpayOrderId))
      .limit(1);
    if (!row) throw new Error("Payment not recognised.");
    if (row.status === "paid") return RazorpayService.result(row.orderId);
    if (row.status === "failed") throw new Error(row.failureReason || "Payment failed.");

    // Never trust the browser: ask Razorpay what really happened.
    let payment = await rzp<RazorpayPayment>("GET", `/payments/${encodeURIComponent(razorpayPaymentId)}`);
    if (
      payment.order_id !== row.id ||
      payment.amount !== row.amountPaise ||
      payment.currency !== row.currency
    ) {
      throw new Error("Payment does not match this order.");
    }

    const method = ALLOWED_METHODS[payment.method];
    if (!method) {
      // EMI, Pay Later, Cardless EMI, wallet... refund and reject.
      if (payment.status === "captured") {
        await rzp("POST", `/payments/${payment.id}/refund`, { amount: payment.amount }).catch(() => {});
      }
      await db
        .update(razorpayCheckouts)
        .set({ status: "failed", razorpayPaymentId: payment.id, failureReason: `Method ${payment.method} not allowed` })
        .where(eq(razorpayCheckouts.id, row.id));
      throw new Error("Only UPI, Card and Net Banking are accepted. Your payment will be refunded.");
    }

    if (payment.status === "authorized") {
      payment = await rzp<RazorpayPayment>("POST", `/payments/${payment.id}/capture`, {
        amount: payment.amount,
        currency: payment.currency,
      });
    }
    if (payment.status !== "captured") throw new Error("Payment is not complete yet.");

    // Claim the row atomically so the callback and the webhook can't both create an order.
    const claimed = await db
      .update(razorpayCheckouts)
      .set({ status: "processing", razorpayPaymentId: payment.id, paymentMethod: method })
      .where(and(eq(razorpayCheckouts.id, row.id), eq(razorpayCheckouts.status, "created")))
      .returning({ id: razorpayCheckouts.id });
    if (claimed.length === 0) {
      // The other path is already handling it; wait briefly for it to finish.
      for (let i = 0; i < 10; i++) {
        await new Promise((r) => setTimeout(r, 500));
        const [again] = await db.select().from(razorpayCheckouts).where(eq(razorpayCheckouts.id, row.id)).limit(1);
        if (again?.status === "paid") return RazorpayService.result(again.orderId);
      }
      return { pending: true };
    }

    try {
      let orderId: string;
      if (row.purpose === "order") {
        const { input, breakdown } = row.payload as { input: CheckoutInput; breakdown: CartPricingBreakdown };
        const created = await OrderService.createOrder({ ...input, paymentMethod: method }, { breakdown });
        orderId = created!.id;
      } else {
        await OrderService.markBalancePaid(row.orderId!);
        orderId = row.orderId!;
      }

      await db
        .update(razorpayCheckouts)
        .set({ status: "paid", orderId, paidAt: new Date() })
        .where(eq(razorpayCheckouts.id, row.id));
      return RazorpayService.result(orderId);
    } catch (err) {
      // Money is captured but saving failed: release the claim so the webhook retry can finish it.
      await db
        .update(razorpayCheckouts)
        .set({ status: "created" })
        .where(eq(razorpayCheckouts.id, row.id));
      throw err;
    }
  }

  private static async result(orderId: string | null) {
    if (!orderId) return { success: true };
    const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    return { success: true, order };
  }
}