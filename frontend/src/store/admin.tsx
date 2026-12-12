import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouterState } from "@tanstack/react-router";
import {
  CUSTOM_DESIGN_OPTIONS,
  DEFAULT_DISCOUNT_TIERS,
  SEED_CATEGORIES,
  SEED_PRODUCTS,
} from "@/data/products";
import { KEYS, readStored, removeStored, writeStored } from "@/lib/storage";
import { callBackendApi, resolveMediaUrl } from "@/lib/api-client";
import type {
  AdminSettings,
  CategoryRegistryItem,
  Coupon,
  CustomDesignOption,
  Customer,
  Order,
  OrderStatus,
  Payment,
  Product,
  ProductReview,
  ShowcaseCustomer,
} from "@/types";
import { toast } from "sonner";

const CUSTOMER_NAMES = [
  "Aarav Sharma",
  "Ananya Iyer",
  "Rohan Mehta",
  "Priya Nair",
  "Kabir Patel",
  "Ishita Rao",
  "Arjun Singh",
  "Meera Das",
  "Dev Malhotra",
  "Zoya Khan",
  "Aditya Bose",
  "Kavya Reddy",
  "Neil Fernandes",
  "Sana Kapoor",
  "Vivaan Joshi",
];
const CITIES = [
  "Mumbai",
  "Bengaluru",
  "Pune",
  "Hyderabad",
  "Chennai",
  "Kolkata",
  "Delhi",
  "Ahmedabad",
];
const STATUSES: OrderStatus[] = ["Placed", "Packed", "Shipped", "Out for Delivery", "Delivered"];
const METHODS: Order["paymentMethod"][] = ["UPI", "Card", "Net Banking", "COD"];

export const DEFAULT_SETTINGS: AdminSettings = {
  gstRate: 5,
  storeName: "Jersey Fit",
  supportEmail: "hello@jerseyfit.in",
  supportPhone: "+91 98765 43210",
  globalRules: {
    customisable: {
      moq: 5,
      discountTiers: DEFAULT_DISCOUNT_TIERS,
      printCharges: { logo: 40, name: 30, number: 30 },
      printChargesByType: {
        "Sublimation Print": { logo: 40, name: 30, number: 30 },
        "DTF Print": { logo: 40, name: 30, number: 30 },
      },
      printTypes: ["Sublimation Print", "DTF Print"],
      addOnsAllowed: { logo: true, name: true, number: true },
      rosterThreshold: 15,
    },
    readymade: { moq: 1, maxQty: 3 },
  },
  categoryRules: {},
  subcategoryRules: {},
};

export interface AdminData {
  products: Product[];
  categories: CategoryRegistryItem[];
  customers: Customer[];
  orders: Order[];
  payments: Payment[];
  coupons: Coupon[];
  settings: AdminSettings;
  showcase: ShowcaseCustomer[];
  customDesignOptions: CustomDesignOption[];
  reviews: ProductReview[];
  ready: boolean;
   setProducts: (data: Product[]) => void;
  saveProduct: (product: Product) => Promise<Product>;
  deleteProduct: (id: string) => Promise<void>;
  deleteProducts: (ids: string[]) => Promise<void>;
  setCategories: (data: CategoryRegistryItem[]) => void;
  setOrders: (data: Order[]) => void;
  setCustomers: (data: Customer[]) => void;
  setPayments: (data: Payment[]) => void;
  setCoupons: (data: Coupon[]) => void;
  setSettings: (data: AdminSettings) => void;
  setShowcase: (data: ShowcaseCustomer[]) => void;
  setCustomDesignOptions: (data: CustomDesignOption[]) => void;
  setReviews: (data: ProductReview[]) => void;
  updateOrderStatus: (id: string, status: OrderStatus, note?: string) => void;
  resetDemo: () => void;
  restoreBackup: (backup: unknown) => void;
}

function makeSeed(now: number) {
  const customers: Customer[] = CUSTOMER_NAMES.map((name, index) => ({
    id: `customer-${index + 1}`,
    name,
    email: `${name.toLowerCase().replaceAll(" ", ".")}@example.in`,
    phone: `+91 98${String(10000000 + index * 73117).slice(0, 8)}`,
    city: CITIES[index % CITIES.length] ?? "Mumbai",
    joinedAt: new Date(now - (index + 2) * 18 * 86400000).toISOString(),
    demo: true,
  }));
  const orders: Order[] = [];
  const payments: Payment[] = [];
  const coupons: Coupon[] = [
    {
      code: "JERSEY100",
      label: "₹100 off",
      amount: 100,
      discountType: "flat",
      minimumSubtotal: 0,
      active: true,
      startsAt: "2026-01-01",
      expiresAt: null,
      usageLimit: null,
      usageCount: 18,
    },
    {
      code: "FIT200",
      label: "₹200 off above ₹2,000",
      amount: 200,
      discountType: "flat",
      minimumSubtotal: 2000,
      active: true,
      startsAt: "2026-01-01",
      expiresAt: null,
      usageLimit: 100,
      usageCount: 9,
    },
    {
      code: "SQUAD500",
      label: "₹500 off above ₹6,000",
      amount: 500,
      discountType: "flat",
      minimumSubtotal: 6000,
      active: true,
      startsAt: "2026-01-01",
      expiresAt: null,
      usageLimit: 50,
      usageCount: 4,
    },
  ];
  const reviews: ProductReview[] = SEED_PRODUCTS.slice(0, 8).map((product, index) => {
    const rating = [5, 4, 5, 3, 5, 4, 2, 5][index] ?? 5;
    return {
      id: `review-${index + 1}`,
      productId: product.id,
      productName: product.name,
      customerName: CUSTOMER_NAMES[(index + 3) % CUSTOMER_NAMES.length] ?? "Jersey Fit customer",
      rating,
      text:
        [
          "Great fit and the print quality held up after washing.",
          "Comfortable material and a clean finish.",
          "The team loved the colours.",
          "Good jersey; delivery could be quicker.",
          "Sizing was accurate for our whole team.",
          "Lightweight and easy to move in.",
          "Print alignment needs a closer check.",
          "Excellent quality for match day.",
        ][index] ?? "Good product.",
      date: new Date(now - (index + 1) * 86400000).toISOString(),
      status: rating >= 4 ? "Positive" : rating === 3 ? "Neutral" : "Needs attention",
    };
  });
  return {
    products: SEED_PRODUCTS,
    categories: SEED_CATEGORIES,
    customers,
    orders,
    payments,
    coupons,
    settings: DEFAULT_SETTINGS,
    showcase: [] as ShowcaseCustomer[],
    customDesignOptions: CUSTOM_DESIGN_OPTIONS,
    reviews,
  };
}

const AdminContext = createContext<AdminData | null>(null);
const KEYS_TO_DATA = [
  KEYS.products,
  KEYS.categories,
  KEYS.customers,
  KEYS.orders,
  KEYS.payments,
  KEYS.coupons,
  KEYS.settings,
  KEYS.showcase,
  KEYS.customDesignOptions,
  KEYS.reviews,
] as const;
function mapOrder(o: any): Order {
  return {
    ...o,
    createdAt: new Date(o.createdAt).toISOString(),
    updatedAt: new Date(o.updatedAt ?? o.createdAt).toISOString(),
    coupon: o.coupon ?? undefined,
    items: (o.items ?? []).map((i: any) => ({
      ...i,
      subCategory: i.subCategory ?? undefined,
            logoDataUrl: resolveMediaUrl(i.logoDataUrl ?? i.logoFileUrl) || undefined,
      rosterFile: i.rosterFileName
        ? { name: i.rosterFileName, mime: "", dataUrl: resolveMediaUrl(i.rosterFileUrl) }
        : undefined,
      discountPct: Number(i.discountPct ?? 0),
    })),
    statusHistory: (o.statusHistory ?? []).map((h: any) => ({
      status: h.status,
      date: new Date(h.date).toISOString(),
      ...(h.note ? { note: h.note } : {}),
    })),
  } as Order;
}
export function AdminProvider({ children }: { children: ReactNode }) {
  const [products, setProductsState] = useState<Product[]>([]);
  const [categories, setCategoriesState] = useState<CategoryRegistryItem[]>([]);
  const [customers, setCustomersState] = useState<Customer[]>([]);
  const [orders, setOrdersState] = useState<Order[]>([]);
  const [payments, setPaymentsState] = useState<Payment[]>([]);
  const [coupons, setCouponsState] = useState<Coupon[]>([]);
  const [settings, setSettingsState] = useState(DEFAULT_SETTINGS);
  const [showcase, setShowcaseState] = useState<ShowcaseCustomer[]>([]);
  const [customDesignOptions, setCustomDesignOptionsState] = useState(CUSTOM_DESIGN_OPTIONS);
  const [reviews, setReviewsState] = useState<ProductReview[]>([]);
  const [ready, setReady] = useState(false);

  const loadOrSeed = useCallback(async () => {
    const productData = readStored(KEYS.products, [] as Product[]);
     const categoryData = readStored(KEYS.categories, [] as CategoryRegistryItem[]);
    const customerData = readStored(KEYS.customers, [] as Customer[]);
    const orderData = readStored(KEYS.orders, [] as Order[]);
    const paymentData = readStored(KEYS.payments, [] as Payment[]);
    const couponData = readStored(KEYS.coupons, [] as Coupon[]);
    const settingsData = readStored(KEYS.settings, DEFAULT_SETTINGS);
    const showcaseData = readStored(KEYS.showcase, [] as ShowcaseCustomer[]);
    const designData = readStored(KEYS.customDesignOptions, [] as CustomDesignOption[]);
    const reviewData = readStored(KEYS.reviews, [] as ProductReview[]);
        const normalizedProducts = productData
      .filter((product) => product.section !== "Custom Your Design")
      .map((product) => ({
        ...product,
        images: Array.isArray(product.images)
          ? product.images.map((u) => resolveMediaUrl(u))
          : [],
        overview: product.overview ?? "",
        washCare: product.washCare ?? "",
        designGuidelines: product.designGuidelines ?? "",
        active: product.active ?? true,
      }));

    setProductsState(normalizedProducts);

    setCategoriesState(categoryData);
    setCustomersState(customerData);
    setOrdersState(orderData);
    setPaymentsState(paymentData);
    setCouponsState(couponData);
    setSettingsState({ ...DEFAULT_SETTINGS, ...settingsData });
    setShowcaseState(showcaseData);
    setCustomDesignOptionsState(designData);
    setReviewsState(reviewData);
    setReady(true);
  }, []);
    const pathname = useRouterState({ select: (s) => s.location.pathname });
  const scopeSyncedAt = useRef<Record<string, number>>({});

  const syncPage = useCallback(async (path: string, force = false) => {
    let token: string | undefined;
    try {
      const sessionStr =
        typeof window !== "undefined" ? window.localStorage.getItem("jf_admin_session") : null;
      token = sessionStr ? JSON.parse(sessionStr)?.token : undefined;
    } catch {
      token = undefined;
    }
    if (!token || path === "/admin/login") return;

    const TTL = 5 * 60 * 1000; // 2 minutes per resource in localStorage
    const isStale = (scope: string) => {
      if (force) return true;
      const mem = scopeSyncedAt.current[scope] ?? 0;
      const ls = readStored<number>(`jf_admin_sync_${scope}`, 0);
      return Date.now() - Math.max(mem, ls) > TTL;
    };
    const markSynced = (scope: string) => {
      const now = Date.now();
      scopeSyncedAt.current[scope] = now;
      writeStored(`jf_admin_sync_${scope}`, now);
    };

    const need = new Set<string>();
    if (path === "/admin" || path === "/admin/" || path.startsWith("/admin/analytics")) {
      need.add("orders");
      need.add("customers");
      need.add("products");
      need.add("payments");
    } else if (path.startsWith("/admin/products")) {
      need.add("products");
      need.add("categories");
    } else if (path.startsWith("/admin/orders") || path.startsWith("/admin/order-status")) {
      need.add("orders");
    } else if (path.startsWith("/admin/customers")) {
      need.add("customers");
      need.add("orders");
    } else if (path.startsWith("/admin/payments")) {
      need.add("payments");
      need.add("orders");
    } else if (path.startsWith("/admin/coupons")) {
      need.add("coupons");
    } else if (
      path.startsWith("/admin/discounts") ||
      path.startsWith("/admin/moq") ||
      path.startsWith("/admin/print-settings")
    ) {
      need.add("rules");
      need.add("categories");
    } else if (path.startsWith("/admin/custom-design")) {
      need.add("customDesign");
    } else if (path.startsWith("/admin/our-customers")) {
      need.add("showcase");
      need.add("categories");
      need.add("products");
    } else if (path.startsWith("/admin/reviews")) {
      need.add("reviews");
    } else if (path.startsWith("/admin/categories")) {
      need.add("categories");
      need.add("products");
    }

    const tasks: Promise<void>[] = [];

    if (need.has("categories") && isStale("categories")) {
      tasks.push(
        callBackendApi<CategoryRegistryItem[]>("storefront.listCategories").then((cats) => {
          if (Array.isArray(cats)) {
            setCategoriesState(cats);
            writeStored(KEYS.categories, cats);
            markSynced("categories");
          }
        }),
      );
    }
    if (need.has("products") && isStale("products")) {
      tasks.push(
               callBackendApi<any>("admin.products.list", { pageSize: 1000 }).then((pr) => {
          if (Array.isArray(pr?.products)) {
            const normalized = pr.products.map((p: Product) => ({
              ...p,
              images: Array.isArray(p.images) ? p.images.map((u) => resolveMediaUrl(u)) : [],
            }));
            setProductsState(normalized);
            writeStored(KEYS.products, normalized);
            markSynced("products");
          }
        }),
      );
    }
      if (need.has("orders") && isStale("orders")) {
      tasks.push(
        (async () => {
          // 1) Cheap meta check — skip full download if unchanged
          try {
            const meta = await callBackendApi<{ count: number; maxUpdatedAt: string | null }>(
              "admin.orders.meta",
              {},
            );
            const cachedMeta = readStored<{ count?: number; maxUpdatedAt?: string | null }>(
              "jf_admin_orders_meta",
              {},
            );
            const cachedOrders = readStored<Order[]>(KEYS.orders, []);
            if (
              cachedOrders.length > 0 &&
              cachedMeta.count === meta.count &&
              cachedMeta.maxUpdatedAt === meta.maxUpdatedAt
            ) {
              setOrdersState(cachedOrders);
              markSynced("orders");
              return;
            }
          } catch {
            // meta failed — fall through to full page fetch
          }

          // 2) Fetch only first page (not 1000)
          const o = await callBackendApi<any>("admin.orders.list", {
            page: 1,
            pageSize: 50,
          });
          if (Array.isArray(o?.orders)) {
            const mapped = o.orders.map(mapOrder);
            setOrdersState(mapped);
            writeStored(KEYS.orders, mapped);
            writeStored("jf_admin_orders_meta", {
              count: o.total ?? mapped.length,
              maxUpdatedAt: o.maxUpdatedAt ?? null,
            });
            markSynced("orders");
          }
        })(),
      );
    }
    if (need.has("customers") && isStale("customers")) {
      tasks.push(
        callBackendApi<Customer[]>("admin.customers.list").then((c) => {
          if (Array.isArray(c)) {
            setCustomersState(c);
            writeStored(KEYS.customers, c);
            markSynced("customers");
          }
        }),
      );
    }
    if (need.has("payments") && isStale("payments")) {
      tasks.push(
        callBackendApi<Payment[]>("admin.payments.list").then((p) => {
          if (Array.isArray(p)) {
            setPaymentsState(p);
            writeStored(KEYS.payments, p);
            markSynced("payments");
          }
        }),
      );
    }
    if (need.has("coupons") && isStale("coupons")) {
      tasks.push(
        callBackendApi<Coupon[]>("admin.coupons.list").then((cp) => {
          if (Array.isArray(cp)) {
            setCouponsState(cp);
            writeStored(KEYS.coupons, cp);
            markSynced("coupons");
          }
        }),
      );
    }
    if (need.has("rules") && isStale("rules")) {
      tasks.push(
        callBackendApi<any[]>("admin.rules.list").then((rules) => {
          const categoryRules: AdminSettings["categoryRules"] = {};
          const subcategoryRules: AdminSettings["subcategoryRules"] = {};
          for (const r of rules) {
            const overrides = Object.fromEntries(
              Object.entries({
                discountTiers: r.discountTiers,
                moq: r.moq,
                maxQty: r.maxQty,
                printTypes: r.printTypes,
                printChargesByType: r.printChargesByType,
                printDescriptionsByType: r.printDescriptionsByType,
              }).filter(([, v]) => v !== null && v !== undefined),
            );
            if (r.scope === "category") categoryRules[r.categorySlug] = overrides;
            if (r.scope === "subcategory")
              subcategoryRules[`${r.categorySlug}:${r.subcategorySlug}`] = overrides;
          }
          setSettingsState((prev) => {
            const next = { ...prev, categoryRules, subcategoryRules };
            writeStored(KEYS.settings, next);
            return next;
          });
          markSynced("rules");
        }),
      );
    }
    if (need.has("customDesign") && isStale("customDesign")) {
      tasks.push(
        callBackendApi<any[]>("storefront.listCustomDesignOptions").then((designs) => {
          if (Array.isArray(designs)) {
            const normalized = designs.map((d) => ({
              id: d.id,
              name: d.name,
              price: Number(d.price),
              description: d.description ?? "",
            }));
            setCustomDesignOptionsState(normalized);
            writeStored(KEYS.customDesignOptions, normalized);
            markSynced("customDesign");
          }
        }),
      );
    }
    if (need.has("showcase") && isStale("showcase")) {
      tasks.push(
        callBackendApi<any[]>("storefront.listShowcase").then((sc) => {
          if (Array.isArray(sc)) {
            const mapped: ShowcaseCustomer[] = sc.map((s) => ({
              id: s.id,
              name: s.name,
              location: s.location,
              description: s.description,
image: resolveMediaUrl(s.image),
              ...(s.category ? { category: s.category } : {}),
              ...(s.subCategory ? { subCategory: s.subCategory } : {}),
              ...(s.productId ? { productId: s.productId } : {}),
            }));
            setShowcaseState(mapped);
            writeStored(KEYS.showcase, mapped);
            markSynced("showcase");
          }
        }),
      );
    }
    if (need.has("reviews") && isStale("reviews")) {
      tasks.push(
        callBackendApi<ProductReview[]>("storefront.listProductReviews").then((rv) => {
          if (Array.isArray(rv)) {
            setReviewsState(rv);
            writeStored(KEYS.reviews, rv);
            markSynced("reviews");
          }
        }),
      );
    }

    await Promise.allSettled(tasks);
  }, []);

  useEffect(() => {
    if (!ready) return;
    void syncPage(pathname);
  }, [ready, pathname, syncPage]);

  useEffect(() => {
    void loadOrSeed();
  }, [loadOrSeed]);

  const update = useCallback(<T,>(key: string, set: (data: T) => void, data: T) => {
    set(data);
    writeStored(key, data);
  }, []);

   // Local-only bulk set (no API). Prefer saveProduct / deleteProduct for form actions.
  const setProducts = useCallback((data: Product[]) => {
    setProductsState(data);
    writeStored(KEYS.products, data);
  }, []);

  const saveProduct = useCallback(
    async (product: Product): Promise<Product> => {
      const exists = products.some((p) => p.id === product.id);

      const codeClash = products.some(
        (p) =>
          p.id !== product.id &&
          p.code.trim().toUpperCase() === product.code.trim().toUpperCase(),
      );
      if (codeClash) {
        throw new Error(
          `Product code "${product.code}" is already used. Please enter a different product code.`,
        );
      }

      try {
        let saved: Product;

        if (!exists) {
          const created = await callBackendApi<any>("admin.products.create", product);
          saved = {
            ...product,
            ...created,
            id: created?.id ?? product.id,
            images: Array.isArray(created?.images)
              ? created.images.map((u: string) => resolveMediaUrl(u))
              : product.images,
          };
        } else {
          const updated = await callBackendApi<any>("admin.products.update", {
            id: product.id,
            data: product,
          });
          saved = {
            ...product,
            ...(updated ?? {}),
            id: product.id,
            images: Array.isArray(updated?.images)
              ? updated.images.map((u: string) => resolveMediaUrl(u))
              : product.images,
          };
        }

        // Only after DB success → UI + localStorage
        setProductsState((current) => {
          const next = exists
            ? current.map((p) => (p.id === saved.id ? saved : p))
            : [saved, ...current];
          writeStored(KEYS.products, next);
          return next;
        });

        return saved;
      } catch (err: any) {
        const message =
          err?.message && !String(err.message).includes("failed with status")
            ? err.message
            : "Could not save this product. Please try again.";
        throw new Error(message);
      }
    },
    [products],
  );

  const deleteProduct = useCallback(async (id: string) => {
    try {
      await callBackendApi("admin.products.delete", { id });
      setProductsState((current) => {
        const next = current.filter((p) => p.id !== id);
        writeStored(KEYS.products, next);
        return next;
      });
    } catch (err: any) {
      throw new Error(
        err?.message || "Could not delete this product. Please try again.",
      );
    }
  }, []);

  const deleteProducts = useCallback(async (ids: string[]) => {
    try {
      if (ids.length === 1 && ids[0]) {
        await callBackendApi("admin.products.delete", { id: ids[0] });
      } else {
        await callBackendApi("admin.products.bulkDelete", { ids });
      }
      setProductsState((current) => {
        const next = current.filter((p) => !ids.includes(p.id));
        writeStored(KEYS.products, next);
        return next;
      });
    } catch (err: any) {
      throw new Error(
        err?.message || "Could not delete the selected products. Please try again.",
      );
    }
  }, []);

  // Sync Categories (Create / Update / Delete) to Database
  const setCategories = useCallback((data: CategoryRegistryItem[]) => {
    setCategoriesState((current) => {
      // Check deleted
      const currentSlugs = new Set(data.map((c) => c.slug));
      const deleted = current.filter((c) => !currentSlugs.has(c.slug));
      for (const d of deleted) {
        void callBackendApi("admin.categories.delete", { slug: d.slug }).catch(() => {});
      }

      // Check create / update
      const oldMap = new Map(current.map((c) => [c.slug, c]));
      for (const item of data) {
        const existing = oldMap.get(item.slug);
        if (!existing) {
          void callBackendApi("admin.categories.create", item).catch(() => {});
        } else if (JSON.stringify(existing) !== JSON.stringify(item)) {
          void callBackendApi("admin.categories.update", { slug: item.slug, data: item }).catch(
            () => {},
          );
        }
      }

      writeStored(KEYS.categories, data);
      return data;
    });
  }, []);

  const setCustomers = useCallback(
    (data: Customer[]) => {
      update(KEYS.customers, setCustomersState, data);
    },
    [update],
  );

  // Sync Orders
  const setOrders = useCallback((data: Order[]) => {
    setOrdersState((current) => {
      // Check for balance paid updates or other changes
      const oldMap = new Map(current.map((o) => [o.id, o]));
      for (const ord of data) {
        const old = oldMap.get(ord.id);
        if (old && old.balancePaid > 0 && ord.balancePaid === 0) {
          void callBackendApi("admin.orders.markBalancePaid", { orderId: ord.id }).catch(() => {});
        }
      }
      writeStored(KEYS.orders, data);
      return data;
    });
  }, []);

  const setPayments = useCallback(
    (data: Payment[]) => {
      update(KEYS.payments, setPaymentsState, data);
    },
    [update],
  );

  // Sync Coupons (Create / Update / Toggle / Delete) to Database
  const pendingCouponSync = useRef<Set<string>>(new Set());

  const setCoupons = useCallback(
    (data: Coupon[]) => {
      const currentList = coupons;
      const currentCodes = new Set(data.map((c) => c.code));
      const deleted = currentList.filter((c) => !currentCodes.has(c.code));
      for (const d of deleted) {
        void callBackendApi("admin.coupons.delete", { code: d.code }).catch(() => {});
      }

      const oldMap = new Map(currentList.map((c) => [c.code, c]));
      for (const item of data) {
        const existing = oldMap.get(item.code);
        if (!existing) {
          if (!pendingCouponSync.current.has(item.code)) {
            pendingCouponSync.current.add(item.code);
            void callBackendApi("admin.coupons.create", item).finally(() => {
              pendingCouponSync.current.delete(item.code);
            });
          }
        } else if (existing.active !== item.active) {
          void callBackendApi("admin.coupons.toggleActive", {
            code: item.code,
            active: item.active,
          }).catch(() => {});
        } else if (JSON.stringify(existing) !== JSON.stringify(item)) {
          void callBackendApi("admin.coupons.update", { code: item.code, data: item }).catch(
            () => {},
          );
        }
      }

      setCouponsState(data);
      writeStored(KEYS.coupons, data);
    },
    [coupons],
  );

  // Sync Settings to Database
  // const setSettings = useCallback((data: AdminSettings) => {
  //   update(KEYS.settings, setSettingsState, data);
  //   void callBackendApi("admin.settings.update", data).catch(() => {});
  // }, [update]);
  const setSettings = useCallback(
    (data: AdminSettings) => {
      update(KEYS.settings, setSettingsState, data);
    },
    [update],
  );

  // Sync Showcase (Create / Delete) to Database
  // const setShowcase = useCallback((data: ShowcaseCustomer[]) => {
  //   setShowcaseState((current) => {
  //     const currentIds = new Set(data.map((s) => s.id));
  //     const deleted = current.filter((s) => !currentIds.has(s.id));
  //     for (const d of deleted) {
  //       void callBackendApi("admin.showcase.delete", { id: d.id }).catch((e) =>
  //         toast.error(`Delete failed: ${e.message}`),
  //       );
  //     }

  //     const oldIds = new Set(current.map((s) => s.id));
  //     for (const item of data) {
  //       if (!oldIds.has(item.id)) {
  //         void callBackendApi("admin.showcase.create", item).catch((e) =>
  //           toast.error(`Not saved to server: ${e.message}`),
  //         );
  //       }
  //     }

  //     writeStored(KEYS.showcase, data);
  //     return data;
  //   });
  // }, []);
  // Sync Showcase (Create / Delete) to Database
  const pendingShowcaseSync = useRef<Set<string>>(new Set());

  const setShowcase = useCallback((data: ShowcaseCustomer[]) => {
    setShowcaseState((current) => {
      // Remove duplicate IDs from frontend state
      const uniqueData = Array.from(new Map(data.map((item) => [item.id, item])).values());

      // --------------------------------------------------
      // 1. Detect deleted showcase items
      // --------------------------------------------------
      const nextIds = new Set(uniqueData.map((item) => item.id));

      const deleted = current.filter((item) => !nextIds.has(item.id));

      for (const item of deleted) {
        void callBackendApi("admin.showcase.delete", {
          id: item.id,
        }).catch((e) => {
          toast.error(`Delete failed: ${e.message}`);
        });
      }

      // --------------------------------------------------
      // 2. Detect newly created showcase items
      // --------------------------------------------------
      const currentIds = new Set(current.map((item) => item.id));

      for (const item of uniqueData) {
        if (!currentIds.has(item.id) && !pendingShowcaseSync.current.has(item.id)) {
          pendingShowcaseSync.current.add(item.id);

          void callBackendApi("admin.showcase.create", item)
            .catch((e) => {
              toast.error(`Not saved to server: ${e.message}`);
            })
            .finally(() => {
              pendingShowcaseSync.current.delete(item.id);
            });
        }
      }

      // --------------------------------------------------
      // 3. Save local cache
      // --------------------------------------------------
      writeStored(KEYS.showcase, uniqueData);

      return uniqueData;
    });
  }, []);

  const setCustomDesignOptions = useCallback(
    (data: CustomDesignOption[]) => {
      update(KEYS.customDesignOptions, setCustomDesignOptionsState, data);
      for (const item of data) {
        void callBackendApi("admin.customDesign.update", {
          id: item.id,
          data: {
            price: item.price,
            description: item.description,
          },
        }).catch((err) => {
          console.warn("Could not save custom design option to backend:", err);
        });
      }
    },
    [update],
  );

  const setReviews = useCallback(
    (data: ProductReview[]) => {
      update(KEYS.reviews, setReviewsState, data);
    },
    [update],
  );

  const updateOrderStatus = useCallback(
    (id: string, status: OrderStatus, note?: string) => {
      const now = new Date().toISOString();
      const next = orders.map((order) =>
        order.id === id
          ? {
              ...order,
              status,
              statusIndex: STATUSES.indexOf(status),
              updatedAt: now,
              statusHistory: [
                ...order.statusHistory,
                { status, date: now, ...(note ? { note } : {}) },
              ],
            }
          : order,
      );
      setOrdersState(next);
      writeStored(KEYS.orders, next);

      // Call backend order status update
      void callBackendApi("admin.orders.updateStatus", { id, status, note }).catch(() => {});
      removeStored("jf_admin_sync_orders");
removeStored("jf_admin_orders_meta");
    },
    [orders],
  );

  const resetDemo = useCallback(() => {
    for (const key of KEYS_TO_DATA) removeStored(key);
    void loadOrSeed();
  }, [loadOrSeed]);

  const restoreBackup = useCallback(
    (backup: unknown) => {
      if (!backup || typeof backup !== "object") throw new Error("Backup file is not valid");
      const data = backup as Partial<Record<keyof typeof KEYS, unknown>>;
      if (Array.isArray(data.products)) setProducts(data.products as Product[]);
      if (Array.isArray(data.categories)) setCategories(data.categories as CategoryRegistryItem[]);
      if (Array.isArray(data.customers)) setCustomers(data.customers as Customer[]);
      if (Array.isArray(data.orders)) setOrders(data.orders as Order[]);
      if (Array.isArray(data.payments)) setPayments(data.payments as Payment[]);
      if (Array.isArray(data.coupons)) setCoupons(data.coupons as Coupon[]);
      if (data.settings && typeof data.settings === "object")
        setSettings(data.settings as AdminSettings);
      if (Array.isArray(data.showcase)) setShowcase(data.showcase as ShowcaseCustomer[]);
      if (Array.isArray(data.customDesignOptions))
        setCustomDesignOptions(data.customDesignOptions as CustomDesignOption[]);
      if (Array.isArray(data.reviews)) setReviews(data.reviews as ProductReview[]);

      void callBackendApi("admin.backup.restore", { backup }).catch(() => {});
    },
    [
      setCategories,
      setCoupons,
      setCustomers,
      setOrders,
      setPayments,
      setProducts,
            saveProduct,
      deleteProduct,
      deleteProducts,
      setSettings,
      setShowcase,
      setCustomDesignOptions,
      setReviews,
    ],
  );

  const value = useMemo<AdminData>(
    () => ({
      products,
      categories,
      customers,
      orders,
      payments,
      coupons,
      settings,
      showcase,
      customDesignOptions,
      reviews,
      ready,
      setProducts,
      saveProduct,
      deleteProduct,
      deleteProducts,
      setCategories,
      setOrders,
      setCustomers,
      setPayments,
      setCoupons,
      setSettings,
      setShowcase,
      setCustomDesignOptions,
      setReviews,
      updateOrderStatus,
      resetDemo,
      restoreBackup,
    }),
    [
      products,
      categories,
      customers,
      orders,
      payments,
      coupons,
      settings,
      showcase,
      customDesignOptions,
      reviews,
      ready,
      setProducts,
            saveProduct,
      deleteProduct,
      deleteProducts,
      setCategories,
      setOrders,
      setCustomers,
      setPayments,
      setCoupons,
      setSettings,
      setShowcase,
      setCustomDesignOptions,
      setReviews,
      updateOrderStatus,
      resetDemo,
      restoreBackup,
    ],
  );

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

export function useAdmin(): AdminData {
  const context = useContext(AdminContext);
  if (!context) throw new Error("Admin data must be used within AdminProvider");
  return context;
}
