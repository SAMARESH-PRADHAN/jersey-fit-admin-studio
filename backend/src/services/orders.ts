import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  or,
  sql,
  gte,
  type SQL,
} from "drizzle-orm";
import { db } from "../db/index.js";
import { customers } from "../db/schema/customers.js";
import {
  orderItems,
  orders,
  orderStatusHistory,
  type OrderStatus,
} from "../db/schema/orders.js";
import { payments } from "../db/schema/payments.js";
import { coupons } from "../db/schema/rules.js";
import { PricingEngine, type CartPricingBreakdown } from "./pricing.js";
import type { createOrderInputSchema } from "../validators/index.js";
import type { z } from "zod";
import { agents, agentCommissions } from "../db/schema/agents.js";
import { productImages } from "../db/schema/catalog.js";

const STATUS_FLOW: OrderStatus[] = [
  "Placed",
  "Packed",
  "Shipped",
  "Out for Delivery",
  "Delivered",
];

export class OrderService {
  static async generateOrderId(): Promise<string> {
    try {
      const res = await db.execute(
        sql`SELECT nextval('order_id_seq') as next_val`,
      );
      const val = res.rows?.[0]?.next_val ?? Date.now();
      return `JF-${val}`;
    } catch {
      // Robust fallback if sequence check fails
      try {
        const [lastOrder] = await db
          .select({ id: orders.id })
          .from(orders)
          .orderBy(desc(orders.createdAt))
          .limit(1);

        if (lastOrder && lastOrder.id.startsWith("JF-")) {
          const num = parseInt(lastOrder.id.replace("JF-", ""), 10);
          if (!isNaN(num)) return `JF-${num + 1}`;
        }
      } catch {
        // ignore
      }
      return `JF-${Date.now().toString().slice(-7)}`;
    }
  }

    /**
   * Saves a PAID order. Only RazorpayService.fulfil() calls this, after the payment is verified.
   * `opts.breakdown` is the server-side price that was charged when the Razorpay order was opened.
   */
  static async createOrder(
    input: z.infer<typeof createOrderInputSchema>,
    opts?: { breakdown?: CartPricingBreakdown },
  ) {
    // 1. Price everything strictly on the SERVER
    const breakdown =
   opts?.breakdown ??
   (await PricingEngine.priceCart(input.cart, input.couponCode, input.referralToken));
    // 2. Validate payment mode constraints
    const hasReadymade = breakdown.items.some(
      (item) => item.family === "readymade",
    );
    if (hasReadymade && input.payMode === "advance") {
      throw new Error(
        "Readymade items require full payment. Advance payment is available only for customisable items.",
      );
    }

    const amountPaid =
      input.payMode === "advance"
        ? Math.round(breakdown.total / 2)
        : breakdown.total;
    const balancePaid = breakdown.total - amountPaid;

    // return await db.transaction(async (tx) => {
    // Find or insert customer in database
    const customerEmail = input.customer.email.toLowerCase().trim();
    const [existing] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.email, customerEmail))
      .limit(1);

    let customerId = existing?.id;
    if (!customerId) {
      customerId = input.customer.id || `customer-${Date.now()}`;
      await db.insert(customers).values({
        id: customerId,
        name: input.customer.name,
        email: customerEmail,
        phone: input.customer.phone,
        city: input.customer.city || "Mumbai",
        joinedAt: new Date(),
      });
    }

    // Generate sequence-driven Order ID
    const orderId = await OrderService.generateOrderId();
    const now = new Date();

    // Insert Order
    const [newOrder] = await db
      .insert(orders)
      .values({
        id: orderId,
        userId: customerId,
        customerName: input.customer.name,
        customerEmail: input.customer.email,
        customerPhone: input.customer.phone,
        address: input.address,
        paymentMethod: input.paymentMethod,
        payMode: input.payMode,
        amountPaid,
        balancePaid,
        subtotal: breakdown.subtotal,
        discount: breakdown.totalTierDiscount + breakdown.couponDiscount,
        coupon: breakdown.couponCode,
        gst: breakdown.gst,
        total: breakdown.total,
        status: "Placed",
        statusIndex: 0,
             agentId: breakdown.agentId ?? null,
     referralTokenSnapshot: breakdown.referralTokenSnapshot ?? null,
     orderSource: breakdown.orderSource ?? "normal",
     agentCommissionTotal: breakdown.agentCommissionTotal ?? 0,
     companyCommissionTotal: breakdown.companyCommissionTotal ?? 0,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

   // Insert Order Items + Agent Commissions
 for (const item of breakdown.items) {
   const [insertedItem] = await db
     .insert(orderItems)
     .values({
       orderId,
       productId: item.productId,
       productName: item.productName,
       family: item.family,
       section: item.section,
       category: item.category,
       subCategory: item.subCategory,
       quantity: item.quantity,
       unitPrice: item.unitPrice,
       size: item.size,
       printType: item.printType,
       addOns: item.addOns,
       logoFileUrl: item.logoFileUrl,
       rosterFileUrl: item.rosterFileUrl,
       rosterFileName: item.rosterFileName,
       names: item.names,
       numbers: item.numbers,
       sizeBreakdown: item.sizeBreakdown,
       note: item.note,
       discountPct: String(item.discountPct),
       originalUnitPrice: item.originalUnitPrice,
       agentUnitPrice: item.agentUnitPrice,
       eligibleMarginPerUnit: item.eligibleMarginPerUnit,
       agentCommissionPerUnit: item.agentCommissionPerUnit,
       companyCommissionPerUnit: item.companyCommissionPerUnit,
     })
     .returning({ id: orderItems.id });

      if (breakdown.agentId && insertedItem && item.totalEligibleMargin > 0) {
     await db
       .insert(agentCommissions)
       .values({
         agentId: breakdown.agentId,
         orderId,
         orderItemId: insertedItem.id,
         originalUnitPrice: item.originalUnitPrice,
         agentUnitPrice: item.agentUnitPrice,
         eligibleMarginPerUnit: item.eligibleMarginPerUnit,
         quantity: item.quantity,
         totalEligibleMargin: item.totalEligibleMargin,
         agentCommission: item.agentCommission,
         companyCommission: item.companyCommission,
         status: "pending",
         createdAt: now,
         updatedAt: now,
       })
       .onConflictDoNothing({ target: agentCommissions.orderItemId });
   }
 }

    // Record initial status history
    await db.insert(orderStatusHistory).values({
      orderId,
      status: "Placed",
      date: now,
      note: "Order placed by customer",
    });

    // Record Payments
    await db.insert(payments).values({
      id: `PAY-${orderId}`,
      orderId,
      customerName: input.customer.name,
      method: input.paymentMethod,
      mode: input.payMode,
      amount: amountPaid,
      date: now,
      status: "Collected",
    });

    if (balancePaid > 0) {
      await db.insert(payments).values({
        id: `BAL-${orderId}`,
        orderId,
        customerName: input.customer.name,
        method: input.paymentMethod,
        mode: input.payMode,
        amount: balancePaid,
        date: now,
        status: "Pending",
      });
    }

    // Increment coupon usage count if used
    if (breakdown.couponCode) {
      await db
        .update(coupons)
        .set({
          usageCount: sql`${coupons.usageCount} + 1`,
          updatedAt: now,
        })
        .where(eq(coupons.code, breakdown.couponCode));
    }

    return newOrder;
    // });
  }

  static async updateOrderStatus(
    id: string,
    status: OrderStatus,
    note?: string,
  ) {
    const statusIndex = STATUS_FLOW.indexOf(status);
    if (statusIndex === -1) {
      throw new Error(`Invalid order status: ${status}`);
    }

    const now = new Date();

    // return await db.transaction(async (tx) => {
    const [order] = await db
      .update(orders)
      .set({
        status,
        statusIndex,
        updatedAt: now,
      })
      .where(eq(orders.id, id))
      .returning();

    if (!order) {
      throw new Error(`Order not found: ${id}`);
    }

    await db.insert(orderStatusHistory).values({
      
      orderId: id,
      status,
      date: now,
      note,
    });
     if (status === "Delivered" && order.balancePaid === 0) {
   await db
     .update(agentCommissions)
     .set({ status: "payable", updatedAt: now })
     .where(
       and(
         eq(agentCommissions.orderId, id),
         eq(agentCommissions.status, "pending"),
       ),
     );
 }

    return order;
    // });
  }

  static async markBalancePaid(orderId: string) {
    const [order] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);

    if (!order) throw new Error(`Order not found: ${orderId}`);
    if (order.balancePaid <= 0) {
      throw new Error(`Order ${orderId} has no pending balance.`);
    }

    const now = new Date();
    const remaining = order.balancePaid;

    // return await db.transaction(async (tx) => {
    const [updatedOrder] = await db
      .update(orders)
      .set({
        amountPaid: order.total,
        balancePaid: 0,
        updatedAt: now,
      })
      .where(eq(orders.id, orderId))
      .returning();

    // Mark existing BAL-* payment as Collected (or insert if missing)
    const balId = `BAL-${orderId}`;
    const [existingBal] = await db
      .select()
      .from(payments)
      .where(eq(payments.id, balId))
      .limit(1);

    if (existingBal) {
      await db
        .update(payments)
        .set({ status: "Collected", date: now, amount: remaining })
        .where(eq(payments.id, balId));
    } else {
      await db.insert(payments).values({
        id: balId,
        orderId,
        customerName: order.customerName,
        method: order.paymentMethod,
        mode: order.payMode,
        amount: remaining,
        date: now,
        status: "Collected",
      });
    }

     if (updatedOrder && updatedOrder.status === "Delivered") {
   await db
     .update(agentCommissions)
     .set({ status: "payable", updatedAt: now })
     .where(
       and(
         eq(agentCommissions.orderId, orderId),
         eq(agentCommissions.status, "pending"),
       ),
     );
 }

    return updatedOrder;
    // });
  }

  static async getCustomerOrders(emailOrUserId: string) {
    const clean = emailOrUserId.toLowerCase().trim();
    const customerOrders = await db
      .select()
      .from(orders)
      .where(
        sql`LOWER(${orders.customerEmail}) = ${clean} OR ${orders.userId} = ${emailOrUserId}`,
      )
      .orderBy(desc(orders.createdAt));

    if (customerOrders.length === 0) return [];

    const orderIds = customerOrders.map((o) => o.id);
    const allItems = await db
      .select()
      .from(orderItems)
      .where(inArray(orderItems.orderId, orderIds));

    const allHistory = await db
      .select()
      .from(orderStatusHistory)
      .where(inArray(orderStatusHistory.orderId, orderIds));

    const productIds = Array.from(
      new Set(
        allItems
          .map((i) => i.productId)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const allImages =
      productIds.length > 0
        ? await db
            .select()
            .from(productImages)
            .where(inArray(productImages.productId, productIds))
        : [];
    const imageByProduct = new Map<string, string>();
    for (const img of allImages.sort((a, b) => a.sortOrder - b.sortOrder)) {
      if (!imageByProduct.has(img.productId))
        imageByProduct.set(img.productId, img.url);
    }
    const itemsMap = new Map<string, typeof allItems>();
    for (const item of allItems) {
      if (!itemsMap.has(item.orderId)) itemsMap.set(item.orderId, []);
      itemsMap.get(item.orderId)!.push(item);
    }

    const historyMap = new Map<string, typeof allHistory>();
    for (const hist of allHistory.sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    )) {
      if (!historyMap.has(hist.orderId)) historyMap.set(hist.orderId, []);
      historyMap.get(hist.orderId)!.push(hist);
    }

    return customerOrders.map((ord) => ({
      ...ord,
      items: (itemsMap.get(ord.id) ?? []).map((it) => ({
        ...it,
        image: it.productId ? (imageByProduct.get(it.productId) ?? null) : null,
      })),
      statusHistory: historyMap.get(ord.id) ?? [],
    }));
  }

  /** Cheap check: has this customer's order list changed? */
  static async getCustomerOrdersMeta(emailOrUserId: string) {
    const clean = emailOrUserId.toLowerCase().trim();
    const [row] = await db
      .select({
        count: sql<number>`count(*)::int`,
        maxUpdatedAt: sql<string | null>`max(${orders.updatedAt})`,
      })
      .from(orders)
      .where(
        sql`LOWER(${orders.customerEmail}) = ${clean} OR ${orders.userId} = ${emailOrUserId}`,
      );

    return {
      count: row?.count ?? 0,
      maxUpdatedAt: row?.maxUpdatedAt
        ? new Date(row.maxUpdatedAt).toISOString()
        : null,
    };
  }

  /** Cheap check for admin list (optional status filter) */
  static async getOrdersMeta(filter?: { status?: string }) {
    const conditions: SQL[] = [];
    if (filter?.status && filter.status !== "all") {
      conditions.push(eq(orders.status, filter.status as OrderStatus));
    }
    const whereClause = conditions.length ? and(...conditions) : undefined;

    const base = db
      .select({
        count: sql<number>`count(*)::int`,
        maxUpdatedAt: sql<string | null>`max(${orders.updatedAt})`,
      })
      .from(orders);

    const [row] = whereClause ? await base.where(whereClause) : await base;

    return {
      count: row?.count ?? 0,
      maxUpdatedAt: row?.maxUpdatedAt
        ? new Date(row.maxUpdatedAt).toISOString()
        : null,
    };
  }

   static async listOrders(filter?: {
    search?: string;
    status?: string;
    family?: string;
    mode?: string;
    orderSource?: "all" | "normal" | "agent";
    agentId?: string;
    agentQuery?: string;
    commissionStatus?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    pageSize?: number;
  }) {
    const page = Math.max(1, filter?.page ?? 1);
    const pageSize = Math.min(Math.max(1, filter?.pageSize ?? 20), 50);
    const offset = (page - 1) * pageSize;

    const conditions: SQL[] = [];

    if (filter?.status && filter.status !== "all") {
      conditions.push(eq(orders.status, filter.status as OrderStatus));
    }
    if (filter?.mode && filter.mode !== "all") {
      conditions.push(eq(orders.payMode, filter.mode as "full" | "advance"));
    }
    if (filter?.orderSource && filter.orderSource !== "all") {
      conditions.push(eq(orders.orderSource, filter.orderSource));
    }
    if (filter?.agentId) {
      conditions.push(eq(orders.agentId, filter.agentId));
    }
    if (filter?.agentQuery?.trim()) {
      const aq = "%" + filter.agentQuery.trim().toLowerCase() + "%";
      conditions.push(
        sql`EXISTS (
          SELECT 1 FROM ${agents}
          WHERE ${agents.id} = ${orders.agentId}
            AND (LOWER(${agents.fullName}) LIKE ${aq} OR LOWER(${agents.agentCode}) LIKE ${aq})
        )`,
      );
    }
    if (filter?.commissionStatus && filter.commissionStatus !== "all") {
      conditions.push(
        sql`EXISTS (
          SELECT 1 FROM ${agentCommissions}
          WHERE ${agentCommissions.orderId} = ${orders.id}
            AND ${agentCommissions.status} = ${filter.commissionStatus}
        )`,
      );
    }
    if (filter?.dateFrom) {
      conditions.push(gte(orders.createdAt, new Date(filter.dateFrom)));
    }
    if (filter?.dateTo) {
      const end = new Date(filter.dateTo);
      end.setHours(23, 59, 59, 999);
      conditions.push(sql`${orders.createdAt} <= ${end}`);
    }
    if (filter?.search?.trim()) {
      const s = "%" + filter.search.trim().toLowerCase() + "%";
      conditions.push(
        or(
          sql`LOWER(${orders.id}) LIKE ${s}`,
          sql`LOWER(${orders.customerName}) LIKE ${s}`,
          sql`LOWER(${orders.customerEmail}) LIKE ${s}`,
        )!,
      );
    }
    // Family: order must have at least one item with that family
    if (filter?.family && filter.family !== "all") {
      conditions.push(
        sql`EXISTS (
          SELECT 1 FROM ${orderItems}
          WHERE ${orderItems.orderId} = ${orders.id}
            AND ${orderItems.family} = ${filter.family}
        )`,
      );
    }
    const whereClause = conditions.length ? and(...conditions) : undefined;

    // Count only matching rows in DB
    const countQuery = db
      .select({ total: sql<number>`count(*)::int` })
      .from(orders);
    const [{ total }] = whereClause
      ? await countQuery.where(whereClause)
      : await countQuery;

    if (!total) {
      return {
        orders: [],
        total: 0,
        page,
        pageSize,
        totalPages: 0,
        maxUpdatedAt: null,
      };
    }

    // Page of orders only
    let pageQuery = db
      .select()
      .from(orders)
      .orderBy(desc(orders.createdAt))
      .limit(pageSize)
      .offset(offset);
    const pageOrders = whereClause
      ? await pageQuery.where(whereClause)
      : await pageQuery;

    const orderIds = pageOrders.map((o) => o.id);

    const allItems =
      orderIds.length > 0
        ? await db
            .select()
            .from(orderItems)
            .where(inArray(orderItems.orderId, orderIds))
        : [];
    const allHistory =
      orderIds.length > 0
        ? await db
            .select()
            .from(orderStatusHistory)
            .where(inArray(orderStatusHistory.orderId, orderIds))
        : [];

    const itemsMap = new Map<string, typeof allItems>();
    for (const item of allItems) {
      if (!itemsMap.has(item.orderId)) itemsMap.set(item.orderId, []);
      itemsMap.get(item.orderId)!.push(item);
    }

    const historyMap = new Map<string, typeof allHistory>();
    for (const hist of allHistory.sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    )) {
      if (!historyMap.has(hist.orderId)) historyMap.set(hist.orderId, []);
      historyMap.get(hist.orderId)!.push(hist);
    }

       const agentIds = Array.from(
      new Set(pageOrders.map((o) => o.agentId).filter((id): id is string => Boolean(id))),
    );
    const agentRows =
      agentIds.length > 0
        ? await db
            .select({ id: agents.id, fullName: agents.fullName, agentCode: agents.agentCode })
            .from(agents)
            .where(inArray(agents.id, agentIds))
        : [];
    const agentMap = new Map(agentRows.map((a) => [a.id, a]));

    const orderComms =
      orderIds.length > 0
        ? await db
            .select()
            .from(agentCommissions)
            .where(inArray(agentCommissions.orderId, orderIds))
        : [];
    const commsMap = new Map<string, typeof orderComms>();
    for (const c of orderComms) {
      if (!commsMap.has(c.orderId)) commsMap.set(c.orderId, []);
      commsMap.get(c.orderId)!.push(c);
    }

    const enriched = pageOrders.map((ord) => {
      const ag = ord.agentId ? agentMap.get(ord.agentId) : undefined;
      const comms = commsMap.get(ord.id) ?? [];
      return {
        ...ord,
        agentName: ag?.fullName ?? null,
        agentCode: ag?.agentCode ?? null,
        commissionStatus: comms[0]?.status ?? null,
        commissions: comms,
        items: itemsMap.get(ord.id) ?? [],
        statusHistory: historyMap.get(ord.id) ?? [],
      };
    });

    const maxUpdatedAt =
      pageOrders.reduce<string | null>((max, o) => {
        const t = o.updatedAt ? new Date(o.updatedAt).toISOString() : null;
        if (!t) return max;
        if (!max || t > max) return t;
        return max;
      }, null);

    return {
      orders: enriched,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      maxUpdatedAt,
    };
  }

  static async getOrder(id: string) {
    const [order] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, id))
      .limit(1);

    if (!order) return null;

    const items = await db
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, id));

    const history = await db
      .select()
      .from(orderStatusHistory)
      .where(eq(orderStatusHistory.orderId, id))
      .orderBy(orderStatusHistory.date);

       const [ag] = order.agentId
      ? await db
          .select({ id: agents.id, fullName: agents.fullName, agentCode: agents.agentCode })
          .from(agents)
          .where(eq(agents.id, order.agentId))
          .limit(1)
      : [undefined];

    const comms = await db
      .select()
      .from(agentCommissions)
      .where(eq(agentCommissions.orderId, id));

    return {
      ...order,
      agentName: ag?.fullName ?? null,
      agentCode: ag?.agentCode ?? null,
      commissionStatus: comms[0]?.status ?? null,
      commissions: comms,
      items,
      statusHistory: history,
    };
  }
}
