import { and, eq, inArray } from "drizzle-orm";
import { db } from "../db/index.js";
import { products } from "../db/schema/catalog.js";
import { customDesignOptions, storeSettings } from "../db/schema/settings.js";
import { agents, agentProductPrices } from "../db/schema/agents.js";
import { CouponService } from "./coupons.js";
import { RulesService } from "./rules.js";
import type { cartItemInputSchema } from "../validators/index.js";
import type { z } from "zod";

export interface PricedCartItem {
  productId: string;
  productName: string;
  family: "customisable" | "readymade";
  section: string;
  category: string;
  subCategory?: string;
  quantity: number;
  unitPrice: number;
  originalUnitPrice: number;
  agentUnitPrice: number;
  eligibleMarginPerUnit: number;
  totalEligibleMargin: number;
  agentCommission: number;
  companyCommission: number;
  agentCommissionPerUnit: number;
  companyCommissionPerUnit: number;
  baseTotal: number;
  discountPct: number;
  discountAmount: number;
  printChargePerItem: number;
  totalPrintCharge: number;
  itemTotal: number;
  size: string;
  printType?: string;
  addOns?: string[];
  names?: string[];
  numbers?: string[];
  note?: string;
  logoFileUrl?: string;
  rosterFileUrl?: string;
  rosterFileName?: string;
  sizeBreakdown?: { size: string; qty: number; names?: string[]; numbers?: string[] }[];
}

export interface CartPricingBreakdown {
  items: PricedCartItem[];
  itemsBaseSubtotal: number;
  totalTierDiscount: number;
  totalPrintCharges: number;
  subtotal: number;
  couponDiscount: number;
  couponCode?: string;
  taxableSubtotal: number;
  gstRate: number;
  gst: number;
  total: number;
  agentId?: string;
  referralTokenSnapshot?: string;
  orderSource: "normal" | "agent";
  agentCommissionTotal: number;
  companyCommissionTotal: number;
}

export class PricingEngine {
  static async priceCart(
    cartItems: Array<z.infer<typeof cartItemInputSchema>>,
    couponCode?: string,
    referralToken?: string,
  ): Promise<CartPricingBreakdown> {
    const [settings] = await db.select().from(storeSettings).limit(1);
    const gstRate = settings ? Number(settings.gstRate) : 5.0;

    // Resolve active referring agent if a referral token was provided
    let activeAgentId: string | undefined;
    let validTokenSnapshot: string | undefined;
    const agentPriceMap = new Map<string, number>();

    const cleanToken = referralToken?.trim();
    if (cleanToken) {
      const [agent] = await db
        .select({ id: agents.id, status: agents.status, referralToken: agents.referralToken })
        .from(agents)
        .where(eq(agents.referralToken, cleanToken))
        .limit(1);

      if (agent && agent.status === "active") {
        activeAgentId = agent.id;
        validTokenSnapshot = agent.referralToken;

        const productIds = Array.from(new Set(cartItems.map((c) => c.productId)));
        if (productIds.length > 0) {
          const overrides = await db
            .select()
            .from(agentProductPrices)
            .where(
              and(
                eq(agentProductPrices.agentId, agent.id),
                inArray(agentProductPrices.productId, productIds),
              ),
            );
          for (const ov of overrides) {
            agentPriceMap.set(ov.productId, ov.agentSellingPrice);
          }
        }
      }
    }

    let itemsBaseSubtotal = 0;
    let totalTierDiscount = 0;
    let totalPrintCharges = 0;
    let agentCommissionTotal = 0;
    let companyCommissionTotal = 0;

    const pricedItems: PricedCartItem[] = [];

    for (const item of cartItems) {
      const [prod] = await db
        .select()
        .from(products)
        .where(eq(products.id, item.productId))
        .limit(1);

      if (!prod) {
        throw new Error(`Product not found: ${item.productId}`);
      }
      if (!prod.active) {
        throw new Error(`Product is no longer available: ${prod.name}`);
      }

      const config = await RulesService.resolvePricingConfig({
        family: prod.family,
        category: prod.category,
        subCategory: prod.subCategory,
      });

      // Enforce MOQ & MaxQty
      if (item.quantity < config.moq) {
        throw new Error(
          `Minimum order quantity for ${prod.name} is ${config.moq} (you selected ${item.quantity}).`,
        );
      }
      if (config.maxQty !== null && item.quantity > config.maxQty) {
        throw new Error(
          `Maximum order quantity for ${prod.name} is ${config.maxQty} (you selected ${item.quantity}).`,
        );
      }

      // Check roster requirement
      if (
        prod.family === "customisable" &&
        item.quantity > config.rosterThreshold &&
        !item.rosterFileUrl
      ) {
        // Enforced warning or requirement
      }

      // Calculate tier discount (applied strictly to product unit price)
      let discountPct = 0;
      if (prod.family === "customisable" && config.discountTiers.length > 0) {
        for (const tier of config.discountTiers) {
          if (
            item.quantity >= tier.min &&
            (tier.max === null || item.quantity <= tier.max)
          ) {
            discountPct = tier.pct;
            break;
          }
        }
      }

           const isCustomDesignTshirt = prod.id === "ct1" || prod.section === "Custom Your Design";
      let originalUnitPrice = prod.price;
      let effectiveUnitPrice = prod.price;

      if (isCustomDesignTshirt) {
        const allDesignOpts = await db.select().from(customDesignOptions);
        const printIdMap: Record<string, string> = {
          "Front Printed Jersey": "front-printed-jersey",
          "Front & Back Printed Jersey": "front-back-printed-jersey",
          "All Over Print Jersey": "all-over-print-jersey",
        };
        const targetId = item.printType ? printIdMap[item.printType] : undefined;
        const matchedOpt = allDesignOpts.find(
          (o) => o.id === targetId || o.name === item.printType,
        );
        if (!matchedOpt) {
          throw new Error(`Invalid custom design option: ${item.printType || "none"}`);
        }
        originalUnitPrice = matchedOpt.price;
        effectiveUnitPrice = matchedOpt.price;
      } else if (activeAgentId && agentPriceMap.has(prod.id)) {
        const candidatePrice = agentPriceMap.get(prod.id)!;
        if (candidatePrice >= prod.price && candidatePrice <= prod.price + 100) {
          effectiveUnitPrice = candidatePrice;
        }
      }

      const eligibleMarginPerUnit = isCustomDesignTshirt
        ? 0
        : Math.max(0, effectiveUnitPrice - originalUnitPrice);
      const totalEligibleMargin = eligibleMarginPerUnit * item.quantity;
      const itemAgentCommission = Math.round((totalEligibleMargin * 80) / 100);
      const itemCompanyCommission = totalEligibleMargin - itemAgentCommission;
      const agentCommissionPerUnit = Math.round((eligibleMarginPerUnit * 80) / 100);
      const companyCommissionPerUnit = eligibleMarginPerUnit - agentCommissionPerUnit;

      agentCommissionTotal += itemAgentCommission;
      companyCommissionTotal += itemCompanyCommission;

      const baseTotal = effectiveUnitPrice * item.quantity;
      const discountAmount = Math.round((baseTotal * discountPct) / 100);

      // Print & add-on charges (already included in unitPrice for ct1)
      let printChargePerItem = 0;
      if (
        !isCustomDesignTshirt &&
        prod.family === "customisable" &&
        item.printType &&
        item.printType !== "No Print"
      ) {
        const chargesByType = config.printChargesByType as Record<string, typeof config.printCharges> | undefined;
        const typeCharges = (chargesByType && chargesByType[item.printType]) ? chargesByType[item.printType] : config.printCharges;
        if (item.addOns && item.addOns.length > 0) {
          for (const addon of item.addOns) {
            const lower = addon.toLowerCase() as "logo" | "name" | "number";
            if (lower in typeCharges) {
              printChargePerItem += typeCharges[lower] ?? 0;
            }
          }
        }
      }

      const totalItemPrintCharge = printChargePerItem * item.quantity;
      const itemTotal = baseTotal - discountAmount + totalItemPrintCharge;

      itemsBaseSubtotal += baseTotal;
      totalTierDiscount += discountAmount;
      totalPrintCharges += totalItemPrintCharge;

      pricedItems.push({
        productId: prod.id,
        productName: prod.name,
        family: prod.family,
        section: prod.section,
        category: prod.category,
        subCategory: prod.subCategory ?? undefined,
        quantity: item.quantity,
        unitPrice: effectiveUnitPrice,
             originalUnitPrice,
     agentUnitPrice: effectiveUnitPrice,
     eligibleMarginPerUnit,
     totalEligibleMargin,
     agentCommission: itemAgentCommission,
     companyCommission: itemCompanyCommission,
     agentCommissionPerUnit,
     companyCommissionPerUnit,
        baseTotal,
        discountPct,
        discountAmount,
        printChargePerItem,
        totalPrintCharge: totalItemPrintCharge,
        itemTotal,
        size: item.size,
        printType: item.printType,
        addOns: item.addOns,
        names: item.names,
        numbers: item.numbers,
        note: item.note,
        logoFileUrl: item.logoFileUrl,
        rosterFileUrl: item.rosterFileUrl,
        rosterFileName: item.rosterFileName,
        sizeBreakdown: item.sizeBreakdown,
      });
    }

    const subtotal = itemsBaseSubtotal + totalPrintCharges;

    // Coupon validation & calculation
    let couponDiscount = 0;
    let appliedCoupon: string | undefined = undefined;

    if (couponCode) {
      const validation = await CouponService.validate(couponCode, subtotal - totalTierDiscount);
      if (validation.valid) {
        couponDiscount = validation.discount;
        appliedCoupon = validation.coupon?.code;
      }
    }

    const taxableSubtotal = Math.max(0, subtotal - totalTierDiscount - couponDiscount);
    const gst = Math.round((taxableSubtotal * gstRate) / 100);
    const total = taxableSubtotal + gst;

     return {
   items: pricedItems,
   itemsBaseSubtotal,
   totalTierDiscount,
   totalPrintCharges,
   subtotal,
   couponDiscount,
   couponCode: appliedCoupon,
   taxableSubtotal,
   gstRate,
   gst,
   total,
   agentId: activeAgentId,
   referralTokenSnapshot: validTokenSnapshot,
   orderSource: activeAgentId ? "agent" : "normal",
   agentCommissionTotal,
   companyCommissionTotal,
 };
  }
}
