import { AuthService } from "../services/auth.js";
import { CatalogService } from "../services/catalog.js";
import { RulesService } from "../services/rules.js";
import { CouponService } from "../services/coupons.js";
import { PricingEngine } from "../services/pricing.js";
import { OrderService } from "../services/orders.js";
import { RazorpayService } from "../services/razorpay.js";
import { CustomerService, PaymentService } from "../services/customers.js";
import { SettingsService } from "../services/settings.js";
import { StorageService } from "../services/storage.js";
import { ReportsService } from "../services/reports.js";
import { BackupService } from "../services/backup.js";
import { AuditService } from "../services/audit.js";
import { AgentService } from "../services/agents.js";

export interface RequestContext {
  token?: string;
  admin?: {
    userId: string;
    email: string;
    role: "admin" | "staff";
    name: string;
  };
  agent?: {
    userId: string;
    email: string;
    role: "agent";
    name: string;
  };
}

export class ApiHandler {
  /**
   * Helper to verify admin auth from Authorization Bearer header
   */
   static async authenticate(authHeader?: string): Promise<RequestContext> {
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return {};
    }
    const token = authHeader.replace("Bearer ", "").trim();
    const payload = await AuthService.verifyToken(token);

    if (!payload) return {};

    if (payload.role === "agent") {
      return {
        token,
        agent: {
          userId: payload.userId,
          email: payload.email,
          role: "agent",
          name: payload.name,
        },
      };
    }

    // admin or staff
    return {
      token,
      admin: {
        userId: payload.userId,
        email: payload.email,
        role: payload.role as "admin" | "staff",
        name: payload.name,
      },
    };
  }

  /**
   * Main dispatch router for backend RPC / serverFn calls
   */
  static async dispatch(
    action: string,
    params: any,
    ctx: RequestContext,
  ): Promise<any> {
    // Check admin requirements
        const requireAdmin = () => {
      if (!ctx.admin) {
        throw new Error("Unauthorized: Admin privileges required.");
      }
    };

   const requireAgent = async () => {
   if (!ctx.agent) {
     throw new Error("Unauthorized: Agent login required.");
   }
   await AgentService.assertActiveAgent(ctx.agent.userId);
 };

    switch (action) {
      // --- Public Storefront Endpoints ---
      case "storefront.getPublicSettings":
        return await SettingsService.getSettings();

           case "storefront.listProducts":
        return await CatalogService.listProducts({ ...params, activeOnly: true });

      case "storefront.getProduct":
        return await CatalogService.getProduct(params.id);

      case "storefront.listCategories":
        return await CatalogService.listCategories();

      case "storefront.resolvePricingConfig":
        return await RulesService.resolvePricingConfig(params);

      case "storefront.validateCoupon":
        return await CouponService.validate(params.code, params.subtotal);

        case "storefront.priceCart":
     return await PricingEngine.priceCart(
       params.cart,
       params.couponCode,
       params.referralToken,
     );

           // --- Razorpay (online payment only) ---
      // Orders are created ONLY after a verified Razorpay payment (see RazorpayService.fulfil).
      case "storefront.payments.createCheckout":
        return await RazorpayService.createCheckout(params);

      case "storefront.payments.createBalanceCheckout":
        return await RazorpayService.createBalanceCheckout(params);

      case "storefront.payments.verify":
        return await RazorpayService.verifyFromClient(params);
      case "storefront.getCustomerOrders":
        return await OrderService.getCustomerOrders(params.email || params.userId);

            case "storefront.getCustomerOrdersMeta":
        return await OrderService.getCustomerOrdersMeta(params.email || params.userId);

      case "storefront.listShowcase":
        return await SettingsService.listShowcase();

      case "storefront.listCustomDesignOptions":
        return await SettingsService.listCustomDesignOptions();

      case "storefront.listProductReviews":
        return await SettingsService.listReviews(params?.productId);

      case "storefront.createReview":
        return await SettingsService.createReview(params);

      case "storefront.signup":
        return await CustomerService.signup(params);

      case "storefront.login":
        return await CustomerService.login(params.email, params.password);
      case "storefront.googleLogin":
        return await CustomerService.googleLogin(params.credential);
      // --- Auth ---
      case "auth.login": {
        const res = await AuthService.login(params.email, params.password);
        await AuditService.log({
          actorId: res.user.id,
          actorEmail: res.user.email,
          action: "auth.login",
          entity: "admin_users",
          entityId: res.user.id,
        });
        return res;
      }

      case "auth.me":
        requireAdmin();
        return { user: ctx.admin };

      // --- Admin Catalog ---
      case "admin.products.list":
        requireAdmin();
        return await CatalogService.listProducts(params);

      case "admin.products.create": {
        requireAdmin();
        const p = await CatalogService.createProduct(params);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "product.create",
          entity: "product",
          entityId: p.id,
          diff: params,
        });
        return p;
      }

      case "admin.products.update": {
        requireAdmin();
        const p = await CatalogService.updateProduct(params.id, params.data);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "product.update",
          entity: "product",
          entityId: params.id,
          diff: params.data,
        });
        return p;
      }

      case "admin.products.delete": {
        requireAdmin();
        const res = await CatalogService.deleteProduct(params.id);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "product.delete",
          entity: "product",
          entityId: params.id,
        });
        return res;
      }

      case "admin.products.bulkDelete": {
        requireAdmin();
        const res = await CatalogService.bulkDeleteProducts(params.ids);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "product.bulk_delete",
          entity: "product",
          entityId: params.ids.join(","),
        });
        return res;
      }

      case "admin.categories.create": {
        requireAdmin();
        const c = await CatalogService.createCategory(params);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "category.create",
          entity: "category",
          entityId: c.slug,
          diff: params,
        });
        return c;
      }

      case "admin.categories.update": {
        requireAdmin();
        const c = await CatalogService.updateCategory(params.slug, params.data);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "category.update",
          entity: "category",
          entityId: params.slug,
          diff: params.data,
        });
        return c;
      }

      case "admin.categories.delete": {
        requireAdmin();
        const res = await CatalogService.deleteCategory(params.slug);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "category.delete",
          entity: "category",
          entityId: params.slug,
        });
        return res;
      }

      // --- Admin Rules ---
      case "admin.rules.save": {
        requireAdmin();
        const res = await RulesService.saveRule(params);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "rule.save",
          entity: "pricing_rule",
          entityId: `${params.scope}:${params.family}:${params.categorySlug ?? ""}`,
          diff: params.values,
        });
        return res;
      }

      case "admin.rules.reset": {
        requireAdmin();
        const res = await RulesService.resetRule(params);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "rule.reset",
          entity: "pricing_rule",
          entityId: `${params.scope}:${params.family}:${params.categorySlug}`,
        });
        return res;
      }

            case "admin.rules.list":
        requireAdmin();
        return await RulesService.listRules();
        
      // --- Admin Coupons ---
      case "admin.coupons.list":
        requireAdmin();
        return await CouponService.list();

      case "admin.coupons.create": {
        requireAdmin();
        const c = await CouponService.create(params);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "coupon.create",
          entity: "coupon",
          entityId: c.code,
          diff: params,
        });
        return c;
      }

      case "admin.coupons.update": {
        requireAdmin();
        const c = await CouponService.update(params.code, params.data);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "coupon.update",
          entity: "coupon",
          entityId: params.code,
          diff: params.data,
        });
        return c;
      }

      case "admin.coupons.toggleActive": {
        requireAdmin();
        const c = await CouponService.toggleActive(params.code, params.active);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "coupon.toggle_active",
          entity: "coupon",
          entityId: params.code,
          diff: { active: params.active },
        });
        return c;
      }

      case "admin.coupons.delete": {
        requireAdmin();
        const res = await CouponService.delete(params.code);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "coupon.delete",
          entity: "coupon",
          entityId: params.code,
        });
        return res;
      }

      // --- Admin Orders ---
      case "admin.orders.list":
        requireAdmin();
        return await OrderService.listOrders(params);
      case "admin.orders.meta":
        requireAdmin();
        return await OrderService.getOrdersMeta(params);
      case "admin.orders.get":
        requireAdmin();
        return await OrderService.getOrder(params.id);

      case "admin.orders.updateStatus": {
        requireAdmin();
        const ord = await OrderService.updateOrderStatus(params.id, params.status, params.note);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "order.update_status",
          entity: "order",
          entityId: params.id,
          diff: { status: params.status, note: params.note },
        });
        return ord;
      }

      case "admin.orders.markBalancePaid": {
        requireAdmin();
        const ord = await OrderService.markBalancePaid(params.orderId);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "order.mark_balance_paid",
          entity: "order",
          entityId: params.orderId,
        });
        return ord;
      }

      // --- Admin Customers & Payments ---
      case "admin.customers.list":
        requireAdmin();
        return await CustomerService.listCustomers(params?.search);

      case "admin.customers.get":
        requireAdmin();
        return await CustomerService.getCustomerDetail(params.id);

      case "admin.payments.list":
        requireAdmin();
        return await PaymentService.listPayments();

      case "admin.payments.summary":
        requireAdmin();
        return await PaymentService.getPaymentsSummary();

      // --- Admin Settings & Options ---
      case "admin.settings.get":
        requireAdmin();
        return await SettingsService.getSettings();

      case "admin.settings.update": {
        requireAdmin();
        const s = await SettingsService.updateSettings(params);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "settings.update",
          entity: "store_settings",
          entityId: "1",
          diff: params,
        });
        return s;
      }

      case "admin.customDesign.update": {
        requireAdmin();
        const opt = await SettingsService.updateCustomDesignOption(params.id, params.data);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "custom_design.update",
          entity: "custom_design_option",
          entityId: params.id,
          diff: params.data,
        });
        return opt;
      }

      case "admin.showcase.create": {
        requireAdmin();
        const sc = await SettingsService.createShowcase(params);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "showcase.create",
          entity: "showcase",
          entityId: sc.id,
        });
        return sc;
      }

      case "admin.showcase.delete": {
        requireAdmin();
        const res = await SettingsService.deleteShowcase(params.id);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "showcase.delete",
          entity: "showcase",
          entityId: params.id,
        });
        return res;
      }

      // --- Storage ---
           // --- Storage ---
      case "storage.getPresignedUploadUrl":
        return await StorageService.getPresignedUploadUrl(params);

      case "storage.uploadBase64":
        return await StorageService.uploadBase64Image(params);

      case "storage.getPresignedDownloadUrl":
        requireAdmin();
        return await StorageService.getPresignedDownloadUrl(params.key);

      // --- Reports & Backup ---
      case "admin.reports.getDashboardStats":
        requireAdmin();
        return await ReportsService.getDashboardStats(params.period);

      case "admin.reports.getAnalytics":
        requireAdmin();
        return await ReportsService.getAnalytics(params.range, params.family);

      case "admin.reports.exportCsv":
        requireAdmin();
        return await ReportsService.exportCsv(params.entity, params.records);

      case "admin.backup.export":
        requireAdmin();
        return await BackupService.exportBackup();

      case "admin.backup.restore": {
        requireAdmin();
        const res = await BackupService.restoreBackup(params.backup);
        await AuditService.log({
          actorId: ctx.admin?.userId,
          actorEmail: ctx.admin!.email,
          action: "system.restore_backup",
          entity: "backup",
          entityId: "system",
        });
        return res;
      }
case "admin.rules.list":
  requireAdmin();
  return await RulesService.listRules();
        // ============================================================
   // AGENT ROUTES
   // ============================================================

   // ---------- Admin: Manage Agents ----------
   case "admin.agents.list": {
     requireAdmin();
     return await AgentService.listAgents(params);
   }

   case "admin.agents.create": {
     requireAdmin();
     const result = await AgentService.createAgent(params);
     await AuditService.log({
       actorId: ctx.admin?.userId,
       actorEmail: ctx.admin!.email,
       action: "agent.create",
       entity: "agent",
       entityId: result.agent.id,
     });
     return result;
   }

   case "admin.agents.get": {
     requireAdmin();
     return await AgentService.getAgent(params.id);
   }

   case "admin.agents.detail": {
     requireAdmin();
     return await AgentService.getAgentDetail(params.id);
   }

   case "admin.agents.update": {
     requireAdmin();
     const updated = await AgentService.updateAgent(params.id, params.data);
     await AuditService.log({
       actorId: ctx.admin?.userId,
       actorEmail: ctx.admin!.email,
       action: "agent.update",
       entity: "agent",
       entityId: params.id,
       diff: params.data,
     });
     return updated;
   }

   case "admin.agents.regenerateCode": {
     requireAdmin();
     const res = await AgentService.regenerateLoginCode(params.id);
     await AuditService.log({
       actorId: ctx.admin?.userId,
       actorEmail: ctx.admin!.email,
       action: "agent.regenerate_code",
       entity: "agent",
       entityId: params.id,
     });
     return res;
   }

   case "admin.agents.setStatus": {
     requireAdmin();
     const updated = await AgentService.setStatus(params.id, params.status);
     await AuditService.log({
       actorId: ctx.admin?.userId,
       actorEmail: ctx.admin!.email,
       action: "agent.set_status",
       entity: "agent",
       entityId: params.id,
       diff: { status: params.status },
     });
     return updated;
   }

   // ---------- Admin: Commissions & Payouts ----------
   case "admin.commissions.list": {
     requireAdmin();
     return await AgentService.listCommissions(params);
   }

   case "admin.commissions.markPayable": {
     requireAdmin();
     const res = await AgentService.markCommissionsPayable(params);
     await AuditService.log({
       actorId: ctx.admin?.userId,
       actorEmail: ctx.admin!.email,
       action: "commission.mark_payable",
       entity: "agent_commission",
       entityId: (params?.commissionIds ?? []).join(","),
     });
     return res;
   }

   case "admin.commissions.adjustOrder": {
     requireAdmin();
     const res = await AgentService.adjustOrderCommission(params);
     await AuditService.log({
       actorId: ctx.admin?.userId,
       actorEmail: ctx.admin!.email,
       action: "commission.adjust_order",
       entity: "order",
       entityId: params?.orderId,
       diff: params,
     });
     return res;
   }

   case "admin.payouts.record": {
     requireAdmin();
     const res = await AgentService.recordPayout(params, ctx.admin?.userId);
     await AuditService.log({
       actorId: ctx.admin?.userId,
       actorEmail: ctx.admin!.email,
       action: "payout.record",
       entity: "agent_payout",
       entityId: res.payout.id,
       diff: { agentId: params.agentId, amount: params.amount, ref: params.paymentReference },
     });
     return res;
   }

   case "admin.payouts.list": {
     requireAdmin();
     return await AgentService.listPayouts(params);
   }

   // ---------- Agent Login (Public) ----------
   case "agent.login": {
     return await AgentService.login(params.loginCode);
   }

   // ---------- Agent Self Routes (Active Agent Required) ----------
   case "agent.me": {
     await requireAgent();
     return await AgentService.getAgentProfile(ctx.agent!.userId);
   }

   case "agent.getDashboard": {
     await requireAgent();
     return await AgentService.getAgentDashboard(ctx.agent!.userId);
   }

   case "agent.getProducts": {
     await requireAgent();
     return await AgentService.getAgentProducts(ctx.agent!.userId);
   }

   case "agent.updateProductPrice": {
     await requireAgent();
     return await AgentService.updateProductPrice(ctx.agent!.userId, params);
   }

   case "agent.resetProductPrice": {
     await requireAgent();
     return await AgentService.resetProductPrice(ctx.agent!.userId, params.productId);
   }

   case "agent.getOrders": {
     await requireAgent();
     return await AgentService.getAgentOrders(ctx.agent!.userId, params);
   }

   case "agent.getEarnings": {
     await requireAgent();
     return await AgentService.getAgentEarnings(ctx.agent!.userId);
   }

   case "agent.getReferralInfo": {
     await requireAgent();
     return await AgentService.getReferralInfo(ctx.agent!.userId);
   }

   // ---------- Storefront: Referral Validation & Pricing ----------
   case "storefront.resolveReferral": {
     return await AgentService.resolveReferral(params.token);
   }

   case "storefront.validateReferral": {
     return await AgentService.validateReferralToken(params.token);
   }

   case "storefront.getAgentPrice": {
     return await AgentService.getAgentPrice(params.agentId, params.productId);
   }
      default:
        throw new Error(`Unknown action: ${action}`);
    }
  }
}
