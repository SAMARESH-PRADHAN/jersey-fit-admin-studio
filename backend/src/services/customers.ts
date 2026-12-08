import { desc, eq, inArray } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db } from "../db/index.js";
import { customers } from "../db/schema/customers.js";
import { orderItems, orders } from "../db/schema/orders.js";
import { payments } from "../db/schema/payments.js";
import { createRemoteJWKSet, jwtVerify } from "jose";

const GOOGLE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);

export class CustomerService {
  static async signup(data: { name: string; email: string; phone: string; password?: string; city?: string }) {
    const email = data.email.toLowerCase().trim();
    const [existing] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.email, email))
      .limit(1);

    if (existing) {
      throw new Error("An account with this email already exists.");
    }

    const passwordHash = data.password ? await bcrypt.hash(data.password, 10) : null;
    const id = `usr_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

    const [newCustomer] = await db
      .insert(customers)
      .values({
        id,
        name: data.name.trim(),
        email,
        phone: data.phone.trim(),
        city: data.city || "Mumbai",
        passwordHash,
        joinedAt: new Date(),
      })
      .returning();

    return {
      id: newCustomer.id,
      name: newCustomer.name,
      email: newCustomer.email,
      phone: newCustomer.phone,
    };
  }

  static async login(email: string, password?: string) {
    const cleanEmail = email.toLowerCase().trim();
    const [cust] = await db
      .select()
      .from(customers)
      .where(eq(customers.email, cleanEmail))
      .limit(1);

        if (!cust) {
      throw new Error("No account found with this email.");
    }

    if (!cust.passwordHash) {
      throw new Error("This account uses Google sign-in. Please use 'Continue with Google'.");
    }
    if (!password || !(await bcrypt.compare(password, cust.passwordHash))) {
      throw new Error("Incorrect password.");
    }

    if (cust.passwordHash && password) {
      const match = await bcrypt.compare(password, cust.passwordHash);
      if (!match) {
        throw new Error("Incorrect password.");
      }
    }

    return {
      id: cust.id,
      name: cust.name,
      email: cust.email,
      phone: cust.phone,
    };
  }

  static async listCustomers(search?: string) {
    const allCustomers = await db.select().from(customers);
    const allOrders = await db.select().from(orders);
    const allItems = await db.select().from(orderItems);

    const itemsByOrder = new Map<string, typeof allItems>();
    for (const item of allItems) {
      if (!itemsByOrder.has(item.orderId)) itemsByOrder.set(item.orderId, []);
      itemsByOrder.get(item.orderId)!.push(item);
    }

    const records = allCustomers.map((cust) => {
      const ownOrders = allOrders.filter(
        (o) => o.customerEmail === cust.email || o.userId === cust.id,
      );
      const spend = ownOrders.reduce((sum, o) => sum + o.total, 0);
      const sorted = ownOrders.sort((a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      const last = sorted[0]?.createdAt ? new Date(sorted[0].createdAt).toISOString() : undefined;

      let customCount = 0;
      let readyCount = 0;

      for (const ord of ownOrders) {
        const items = itemsByOrder.get(ord.id) ?? [];
        if (items.some((i) => i.family === "customisable")) customCount++;
        if (items.some((i) => i.family === "readymade")) readyCount++;
      }

      return {
        ...cust,
        orderCount: ownOrders.length,
        spend,
        avg: ownOrders.length > 0 ? Math.round(spend / ownOrders.length) : 0,
        last,
        custom: customCount,
        ready: readyCount,
      };
    });

    if (!search) return records;

    const s = search.toLowerCase();
    return records.filter(
      (c) =>
        c.name.toLowerCase().includes(s) ||
        c.email.toLowerCase().includes(s) ||
        c.city.toLowerCase().includes(s),
    );
  }

  static async getCustomerDetail(id: string) {
    const [cust] = await db
      .select()
      .from(customers)
      .where(eq(customers.id, id))
      .limit(1);

    if (!cust) return null;

    const ownOrders = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, id))
      .orderBy(desc(orders.createdAt));

    const ownOrderIds = ownOrders.map((o) => o.id);
    const allItems =
      ownOrderIds.length > 0
        ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ownOrderIds))
        : [];
    const itemsMap = new Map<string, typeof allItems>();
    for (const item of allItems) {
      if (!itemsMap.has(item.orderId)) itemsMap.set(item.orderId, []);
      itemsMap.get(item.orderId)!.push(item);
    }

    const enrichedOrders = ownOrders.map((o) => ({
      ...o,
      items: itemsMap.get(o.id) ?? [],
    }));

    const spend = ownOrders.reduce((sum, o) => sum + o.total, 0);

    return {
      customer: cust,
      spend,
      orderCount: ownOrders.length,
      avg: ownOrders.length > 0 ? Math.round(spend / ownOrders.length) : 0,
      orders: enrichedOrders,
    };
  }

    static async googleLogin(credential: string) {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) throw new Error("Google login is not configured on the server.");
    if (!credential) throw new Error("Missing Google credential.");

    let payload;
    try {
      ({ payload } = await jwtVerify(credential, GOOGLE_JWKS, {
        issuer: ["https://accounts.google.com", "accounts.google.com"],
        audience: clientId,
      }));
    } catch {
      throw new Error("Google sign-in could not be verified. Please try again.");
    }

    if (!payload.email || payload.email_verified !== true) {
      throw new Error("Your Google email is not verified.");
    }

    const email = String(payload.email).toLowerCase().trim();
    const name = String(payload.name ?? email.split("@")[0]);

    const [existing] = await db
      .select()
      .from(customers)
      .where(eq(customers.email, email))
      .limit(1);

    if (existing) {
      return { id: existing.id, name: existing.name, email: existing.email, phone: existing.phone };
    }

    const id = `usr_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    const [created] = await db
      .insert(customers)
      .values({ id, name, email, phone: "", city: "Mumbai", passwordHash: null, joinedAt: new Date() })
      .returning();

    return { id: created.id, name: created.name, email: created.email, phone: created.phone };
  }
}

export class PaymentService {
  static async listPayments() {
    return await db.select().from(payments).orderBy(desc(payments.date));
  }

  static async getPaymentsSummary() {
    const all = await db.select().from(payments);
    const now = Date.now();

    const collectedSince = (ms: number) =>
      all
        .filter(
          (p) =>
            p.status === "Collected" &&
            now - new Date(p.date).getTime() < ms,
        )
        .reduce((sum, p) => sum + p.amount, 0);

    const lifetimeCollected = all
      .filter((p) => p.status === "Collected")
      .reduce((sum, p) => sum + p.amount, 0);

    const pendingBalance = all
      .filter((p) => p.status === "Pending")
      .reduce((sum, p) => sum + p.amount, 0);

    const methods = ["UPI", "Card", "Net Banking", "COD"] as const;
    const byMethod = methods.map((m) => ({
      name: m,
      value: all
        .filter((p) => p.method === m && p.status === "Collected")
        .reduce((sum, p) => sum + p.amount, 0),
    }));

    return {
      today: collectedSince(86400000),
      last7Days: collectedSince(7 * 86400000),
      last30Days: collectedSince(30 * 86400000),
      lifetime: lifetimeCollected,
      pending: pendingBalance,
      byMethod,
    };
  }
}
