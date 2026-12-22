import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Package,
  Pencil,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sun,
  TrendingUp,
  User,
  Wallet,
} from "lucide-react";
import { callBackendApi, resolveMediaUrl } from "@/lib/api-client";
import { KEYS, readStored, removeStored, writeStored } from "@/lib/storage";
import {
  DataTable,
  formatDateTime,
  formatMoney,
  PageHeader,
  StatCard,
  StatusBadge,
} from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  AgentCommissionRow,
  AgentPayoutRow,
  AgentProductPriceRow,
  Order,
  SalesAgent,
} from "@/types";

const STOREFRONT_BASE =
  ((import.meta as any).env?.VITE_STOREFRONT_URL as string | undefined)?.replace(/\/$/, "") ||
  "https://jersifit.com";

const CHART_COLORS = [
  "var(--admin-blue)",
  "var(--admin-orange)",
  "var(--admin-lime)",
  "var(--admin-teal)",
  "var(--admin-chart-5)",
];

function getReferralUrl(token: string) {
  return `${STOREFRONT_BASE}/?ref=${token}`;
}

function copyText(text: string, label: string) {
  void navigator.clipboard.writeText(text);
  toast.success(`${label} copied`);
}

function shareReferralWhatsApp(referralUrl: string, agentName: string) {
  const msg = [
    `Hi! Check out custom sports jerseys & team kits from Jersifit.`,
    `Order through my partner link for dedicated support:`,
    referralUrl,
    `- ${agentName}`,
  ].join("\n");
  window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
}

function CommissionBadge({ status }: { status: string }) {
  const cls =
    status === "paid"
      ? "border-admin-lime/30 bg-admin-lime/15 text-admin-lime"
      : status === "payable"
        ? "border-admin-blue/30 bg-admin-blue/15 text-admin-blue"
        : status === "reversed"
          ? "border-destructive/30 bg-destructive/15 text-destructive"
          : "border-admin-orange/30 bg-admin-orange/15 text-admin-orange";
  return (
    <Badge variant="outline" className={`capitalize ${cls}`}>
      {status}
    </Badge>
  );
}

const agentNavItems = [
  ["Dashboard", "/agent", LayoutDashboard],
  ["My Products", "/agent/products", Package],
  ["My Orders", "/agent/orders", ShoppingBag],
  ["My Earnings", "/agent/earnings", Wallet],
  ["My Profile", "/agent/profile", User],
] as const;

// ============================================================
// 1. AGENT SHELL (LAYOUT)
// ============================================================

export function AgentShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [theme, setTheme] = useState<"dark" | "light">(() => readStored(KEYS.theme, "dark"));
  const [mobileOpen, setMobileOpen] = useState(false);

  const session = readStored<{ token?: string; agent?: SalesAgent } | null>(
    KEYS.agentSession,
    null,
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.classList.toggle("admin-dark", theme === "dark");
    root.classList.toggle("admin-light", theme === "light");
  }, [theme]);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    writeStored(KEYS.theme, next);
  };

  const logout = () => {
    removeStored(KEYS.agentSession);
    toast.success("Signed out");
    void navigate({ to: "/agent/login" });
  };

  const current = agentNavItems.find(([, href]) => location.pathname === href);
  const pageTitle = current?.[0] ?? "Agent Portal";

  const navContent = (
    <>
      <div className="flex h-[76px] items-center gap-3 border-b border-sidebar-border px-5">
        <img src="/Logo.svg" alt="Jersifit" className="h-10 w-auto max-w-[140px] object-contain" />
        <div className="min-w-0">
          <p className="font-display text-lg leading-none">JERSIFIT</p>
        </div>
        <span className="ml-auto rounded-full border border-sidebar-border px-2 py-1 text-[9px] font-semibold uppercase tracking-wider text-admin-lime">
          Agent
        </span>
      </div>
      <div className="admin-scroll flex-1 overflow-y-auto px-3 py-4">
        <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.16em] text-muted-foreground">
          AGENT PORTAL
        </p>
        <div className="space-y-1">
          {agentNavItems.map(([label, href, Icon]) => {
            const active = location.pathname === href;
            return (
              <Link
                key={href}
                to={href}
                onClick={() => setMobileOpen(false)}
                className={`group flex h-10 items-center gap-3 rounded-lg px-3 text-[13px] font-medium transition-all ${
                  active
                    ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-admin-glow"
                    : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                }`}
              >
                <Icon className="size-[17px] shrink-0" />
                <span className="truncate">{label}</span>
                {active && <span className="ml-auto size-1.5 rounded-full bg-current" />}
              </Link>
            );
          })}
        </div>
      </div>
      <div className="border-t border-sidebar-border p-3">
        <div className="flex items-center gap-3 rounded-xl bg-sidebar-accent/70 p-3">
          <div className="flex size-9 items-center justify-center rounded-full bg-admin-lime/15 text-admin-lime">
            <ShieldCheck className="size-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold">
              {session?.agent?.fullName ?? "Sales Agent"}
            </p>
            <p className="text-[10px] text-muted-foreground">
              {session?.agent?.agentCode ?? "Partner"}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label="Sign out"
            onClick={logout}
          >
            <LogOut className="size-4" />
          </Button>
        </div>
      </div>
    </>
  );

  return (
    <div className={`admin-theme ${theme === "dark" ? "admin-dark" : "admin-light"}`}>
      <div className="admin-frame flex min-h-screen w-full">
        <aside className="admin-sidebar hidden h-screen w-[256px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:sticky lg:top-0 lg:flex">
          {navContent}
        </aside>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <button
              aria-label="Close navigation"
              className="absolute inset-0 bg-foreground/35"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="admin-sidebar relative flex h-full w-[min(300px,85vw)] flex-col border-r border-sidebar-border bg-sidebar shadow-2xl">
              {navContent}
            </aside>
          </div>
        )}
        <main className="min-w-0 flex-1">
          <header className="admin-topbar sticky top-0 z-30 flex h-[68px] items-center gap-3 border-b border-border/75 px-4 sm:px-6 lg:px-8">
            <Button
              variant="outline"
              size="icon"
              className="size-9 lg:hidden"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="hidden size-9 lg:inline-flex"
              aria-label="Toggle compact navigation"
              onClick={(event) => {
                const aside = event.currentTarget
                  .closest(".admin-frame")
                  ?.querySelector(".admin-sidebar");
                aside?.classList.toggle("admin-sidebar-compact");
              }}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
              <span>Jersifit Agent</span>
              <ChevronRight className="size-3" />
              <span className="font-semibold text-foreground">{pageTitle}</span>
            </div>
            <div className="ml-auto" />
            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              onClick={toggleTheme}
            >
              {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>
            <Button variant="outline" size="sm" onClick={logout}>
              <LogOut className="size-3.5" />
              Sign out
            </Button>
          </header>
          <div className="mx-auto w-full max-w-[1480px] px-4 pb-12 pt-6 sm:px-6 lg:px-8">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 9 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
            >
              {children}
            </motion.div>
          </div>
        </main>
      </div>
    </div>
  );
}

// ============================================================
// 2. AGENT LOGIN PAGE (/agent/login)
// ============================================================

export function AgentLoginPage() {
  const navigate = useNavigate();
  const [loginCode, setLoginCode] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = loginCode.trim().toUpperCase();
    if (clean.length < 6) {
      toast.error("Please enter your 8-character Agent Login Code.");
      return;
    }

    setLoading(true);
    try {
      const res = await callBackendApi<{ token: string; agent: SalesAgent }>("agent.login", {
        loginCode: clean,
      });
      writeStored(KEYS.agentSession, { token: res.token, agent: res.agent });
      toast.success(`Welcome, ${res.agent.fullName}`);
      void navigate({ to: "/agent" });
    } catch (err: any) {
      toast.error(err?.message || "Invalid or inactive login code");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-theme admin-dark flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="admin-panel w-full max-w-md border-border/80 shadow-admin-card">
        <CardHeader className="space-y-2 text-center">
          <img src="/Logo.svg" alt="Jersifit" className="mx-auto h-12 w-auto object-contain" />
          <CardTitle className="font-display text-2xl">Sales Agent Portal</CardTitle>
          <p className="text-xs text-muted-foreground">
            Sign in with the unique Agent Login Code provided by Jersifit Admin.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void submit(e)} className="space-y-4">
            <label className="block space-y-1.5 text-xs font-medium">
              Agent Login Code
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={loginCode}
                  onChange={(e) => setLoginCode(e.target.value.toUpperCase())}
                  placeholder="e.g. X7K9M2PQ"
                  className="pl-9 font-mono uppercase tracking-widest"
                  autoFocus
                />
              </div>
            </label>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Signing in…" : "Sign in to Agent Dashboard"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================
// 3. AGENT DASHBOARD PAGE (/agent)
// ============================================================

export function AgentDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    stats: {
      totalOrders: number;
      totalSales: number;
      totalProductsSold: number;
      totalCommissionEarned: number;
      pendingCommission: number;
      payableCommission: number;
      paidCommission: number;
    };
    monthlyPerformance: Array<{ month: string; sales: number; commission: number; orders: number }>;
    statusDistribution: Array<{ name: string; value: number }>;
    recentOrders: Order[];
    referralInfo: { agentCode: string; referralToken: string };
  } | null>(null);

  const session = readStored<{ agent?: SalesAgent } | null>(KEYS.agentSession, null);

  useEffect(() => {
    setLoading(true);
    void callBackendApi("agent.getDashboard")
      .then((res) => setData(res))
      .catch((err: any) => toast.error(err?.message || "Failed to load dashboard"))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return <p className="text-sm text-muted-foreground">Loading dashboard…</p>;
  }

  const referralUrl = getReferralUrl(data.referralInfo.referralToken);

  return (
    <>
      <PageHeader
        title={`Welcome, ${session?.agent?.fullName ?? data.referralInfo.agentCode}`}
        description="Track your referral orders, monthly sales, custom product margins, and payouts."
      />

      {/* Referral Link Banner */}
      <Card className="admin-panel mb-6 border-admin-lime/30 bg-admin-lime/5">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-admin-lime">
              Your Customer Referral Link ({data.referralInfo.agentCode})
            </p>
            <p className="mt-1 truncate font-mono text-xs text-foreground">{referralUrl}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => copyText(referralUrl, "Referral link")}
            >
              <Copy className="size-3.5" />
              Copy Link
            </Button>
            <Button
              size="sm"
              onClick={() =>
                shareReferralWhatsApp(referralUrl, session?.agent?.fullName ?? "Jersifit Partner")
              }
            >
              <MessageCircle className="size-3.5" />
              Share on WhatsApp
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 7 KPI Cards */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Orders"
          value={String(data.stats.totalOrders)}
          icon={ShoppingBag}
          accent="blue"
        />
        <StatCard
          title="Total Sales"
          value={formatMoney(data.stats.totalSales)}
          icon={TrendingUp}
          accent="teal"
        />
        <StatCard
          title="Products Sold"
          value={String(data.stats.totalProductsSold)}
          icon={Package}
          accent="orange"
        />
        <StatCard
          title="Total Commission Earned"
          value={formatMoney(data.stats.totalCommissionEarned)}
          icon={Wallet}
          accent="lime"
        />
        <StatCard
          title="Pending Commission"
          value={formatMoney(data.stats.pendingCommission)}
          icon={Clock3}
          accent="orange"
        />
        <StatCard
          title="Payable Commission"
          value={formatMoney(data.stats.payableCommission)}
          icon={Wallet}
          accent="blue"
        />
        <StatCard
          title="Paid Commission"
          value={formatMoney(data.stats.paidCommission)}
          icon={Check}
          accent="lime"
        />
      </div>

      {/* Charts */}
      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Card className="admin-panel">
          <CardHeader>
            <CardTitle className="text-base">Monthly Sales Performance</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthlyPerformance}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="month" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip />
                <Bar dataKey="sales" fill="var(--admin-blue)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="admin-panel">
          <CardHeader>
            <CardTitle className="text-base">Monthly Commission Performance</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthlyPerformance}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="month" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip />
                <Bar dataKey="commission" fill="var(--admin-lime)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="admin-panel">
          <CardHeader>
            <CardTitle className="text-base">Order Status Distribution</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.statusDistribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={78}
                  label
                >
                  {data.statusDistribution.map((entry, idx) => (
                    <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Recent Orders */}
      <Card className="admin-panel">
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="text-base">Recent Orders</CardTitle>
          <Link to="/agent/orders">
            <Button size="sm" variant="outline">
              View All Orders
            </Button>
          </Link>
        </CardHeader>
        <CardContent>
          <DataTable
            rows={data.recentOrders}
            exportName="agent-recent-orders"
            columns={[
              {
                key: "id",
                label: "Order ID",
                render: (o) => <span className="font-semibold">{o.id}</span>,
              },
              { key: "customerName", label: "Customer", render: (o) => o.customerName },
              { key: "createdAt", label: "Date", render: (o) => formatDateTime(o.createdAt) },
              {
                key: "total",
                label: "Order Total",
                exportType: "money",
                render: (o) => formatMoney(o.total),
              },
              {
                key: "agentCommissionTotal",
                label: "Your Commission",
                exportType: "money",
                render: (o) => (
                  <span className="font-semibold text-admin-lime">
                    {formatMoney(o.agentCommissionTotal ?? 0)}
                  </span>
                ),
              },
              { key: "status", label: "Status", render: (o) => <StatusBadge status={o.status} /> },
            ]}
          />
        </CardContent>
      </Card>
    </>
  );
}

// ============================================================
// 4. AGENT PRODUCTS & CUSTOM PRICING PAGE (/agent/products)
// ============================================================

export function AgentProductsPage() {
  const [products, setProducts] = useState<AgentProductPriceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [subCategoryFilter, setSubCategoryFilter] = useState("all");
  const [editedOnly, setEditedOnly] = useState(false);
  const [editing, setEditing] = useState<AgentProductPriceRow | null>(null);
  const [priceInput, setPriceInput] = useState("");
  const [saving, setSaving] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const list = await callBackendApi<AgentProductPriceRow[]>("agent.getProducts");
      setProducts(Array.isArray(list) ? list : []);
    } catch (err: any) {
      toast.error(err?.message || "Could not load product catalog");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category))).sort(),
    [products],
  );

  const subCategories = useMemo(
    () =>
      Array.from(
        new Set(
          products
            .filter((p) => categoryFilter === "all" || p.category === categoryFilter)
            .map((p) => p.subCategory)
            .filter((s): s is string => Boolean(s)),
        ),
      ).sort(),
    [products, categoryFilter],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
      if (subCategoryFilter !== "all" && (p.subCategory ?? "") !== subCategoryFilter) return false;
      if (editedOnly && !p.hasCustomPrice) return false;
      if (q) {
        const hay = `${p.name} ${p.code} ${p.category} ${p.subCategory ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, search, categoryFilter, subCategoryFilter, editedOnly]);

  const clearFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setSubCategoryFilter("all");
    setEditedOnly(false);
  };

  const savePrice = async () => {
    if (!editing) return;
    const val = Math.round(Number(priceInput));
    if (!Number.isFinite(val)) {
      toast.error("Enter a valid whole-rupee price.");
      return;
    }
    if (val < editing.originalPrice) {
      toast.error(`Minimum allowed price is ₹${editing.originalPrice}`);
      return;
    }
    if (val > editing.maxAllowedPrice) {
      toast.error(`Maximum allowed price is ₹${editing.maxAllowedPrice} (original + ₹100)`);
      return;
    }

    setSaving(true);
    try {
      await callBackendApi("agent.updateProductPrice", {
        productId: editing.id,
        agentSellingPrice: val,
      });
      toast.success("Selling price updated");
      setEditing(null);
      await loadProducts();
    } catch (err: any) {
      toast.error(err?.message || "Could not update price");
    } finally {
      setSaving(false);
    }
  };

  const resetPrice = async (productId: string) => {
    try {
      await callBackendApi("agent.resetProductPrice", { productId });
      toast.success("Reset to original Jersifit price");
      await loadProducts();
    } catch (err: any) {
      toast.error(err?.message || "Failed to reset price");
    }
  };

  return (
    <>
      <PageHeader
        title="My Products & Pricing"
        description="Set your selling price up to +₹100 above the original Jersifit price. You earn 80% of the added margin."
      />

            <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Search Products
          </label>
          <Input
            className="w-full sm:w-60"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, code, category…"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Category
          </label>
          <Select
            value={categoryFilter}
            onValueChange={(v) => {
              setCategoryFilter(v);
              setSubCategoryFilter("all");
            }}
          >
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Subcategory
          </label>
          <Select value={subCategoryFilter} onValueChange={setSubCategoryFilter}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Subcategories</SelectItem>
              {subCategories.map((sub) => (
                <SelectItem key={sub} value={sub}>
                  {sub}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button
          type="button"
          variant={editedOnly ? "default" : "outline"}
          onClick={() => setEditedOnly((v) => !v)}
        >
          {editedOnly ? "Showing Edited Only" : "Edited Products Only"}
        </Button>

        {(search || categoryFilter !== "all" || subCategoryFilter !== "all" || editedOnly) && (
          <Button type="button" variant="ghost" onClick={clearFilters}>
            Clear Filters
          </Button>
        )}
      </div>

      {loading && <p className="mb-2 text-xs text-muted-foreground">Loading catalog…</p>}

      <DataTable
        rows={filtered}
        exportName="agent-product-pricing"
        columns={[
          {
            key: "name",
            label: "Product",
            render: (p) => (
              <div className="flex items-center gap-3">
                <img
                  src={resolveMediaUrl(p.images[0]) || "/Logo.svg"}
                  alt={p.name}
                  className="size-11 shrink-0 rounded-lg border border-border object-cover bg-background"
                />
                <div>
                  <p className="font-medium">{p.name}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {p.code} · {p.category}
                    {p.subCategory ? ` / ${p.subCategory}` : ""}
                  </p>
                </div>
              </div>
            ),
          },
          {
            key: "originalPrice",
            label: "Original Price",
            exportType: "money",
            render: (p) => <span>{formatMoney(p.originalPrice)}</span>,
          },
          {
            key: "agentSellingPrice",
            label: "Your Selling Price",
            exportType: "money",
            render: (p) => (
              <span className="font-semibold text-admin-blue">
                {formatMoney(p.agentSellingPrice)}
              </span>
            ),
          },
          {
            key: "maxAllowedPrice",
            label: "Max Allowed",
            exportType: "money",
            render: (p) => (
              <span className="text-muted-foreground">{formatMoney(p.maxAllowedPrice)}</span>
            ),
          },
          {
            key: "additionalMargin",
            label: "Margin / Unit (Your 80%)",
            exportType: "money",
            render: (p) => {
              const comm80 = Math.round((p.additionalMargin * 80) / 100);
              return (
                <div>
                  <span className={p.additionalMargin > 0 ? "font-semibold text-admin-lime" : ""}>
                    +{formatMoney(p.additionalMargin)}
                  </span>
                  {p.additionalMargin > 0 && (
                    <p className="text-[10px] text-muted-foreground">
                      You earn {formatMoney(comm80)}/pc
                    </p>
                  )}
                </div>
              );
            },
          },
          {
            key: "hasCustomPrice",
            label: "Pricing Status",
            render: (p) => (
              <Badge
                variant="outline"
                className={
                  p.hasCustomPrice ? "border-admin-lime/40 bg-admin-lime/15 text-admin-lime" : ""
                }
              >
                {p.hasCustomPrice ? "Custom Price" : "Original Price"}
              </Badge>
            ),
          },
          {
            key: "actions",
            label: "Actions",
            exportable: false,
            render: (p) => (
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditing(p);
                    setPriceInput(String(p.agentSellingPrice));
                  }}
                >
                  <Pencil className="size-3.5" />
                  Edit
                </Button>
                {p.hasCustomPrice && (
                  <Button
                    size="sm"
                    variant="ghost"
                    title="Reset to Original Price"
                    onClick={() => void resetPrice(p.id)}
                  >
                    <RotateCcw className="size-3.5" />
                  </Button>
                )}
              </div>
            ),
          },
        ]}
      />

      {/* Edit Price Dialog */}
      <Dialog open={Boolean(editing)} onOpenChange={() => setEditing(null)}>
        <DialogContent className="admin-dialog max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Agent Selling Price</DialogTitle>
            <DialogDescription>{editing?.name}</DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-border p-3">
                <div>
                  <p className="text-muted-foreground">Original Price</p>
                  <p className="text-sm font-bold">{formatMoney(editing.originalPrice)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Maximum Allowed (+₹100)</p>
                  <p className="text-sm font-bold text-admin-orange">
                    {formatMoney(editing.maxAllowedPrice)}
                  </p>
                </div>
              </div>

              <label className="block space-y-1.5 font-medium">
                Your Selling Price (₹)
                <Input
                  type="number"
                  min={editing.originalPrice}
                  max={editing.maxAllowedPrice}
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                />
              </label>

              {(() => {
                const candidate = Math.round(Number(priceInput) || 0);
                const margin = Math.max(0, candidate - editing.originalPrice);
                const comm = Math.round((margin * 80) / 100);
                return (
                  <div className="rounded-xl border border-admin-lime/30 bg-admin-lime/10 p-3 space-y-1">
                    <p>
                      Additional Margin:{" "}
                      <strong className="text-admin-lime">{formatMoney(margin)} / unit</strong>
                    </p>
                    <p>
                      Your Commission (80%):{" "}
                      <strong className="text-admin-lime">{formatMoney(comm)} / unit</strong>
                    </p>
                  </div>
                );
              })()}

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button disabled={saving} onClick={() => void savePrice()}>
                  {saving ? "Saving…" : "Save Price"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

// ============================================================
// 5. AGENT ORDERS PAGE (/agent/orders)
// ============================================================

export function AgentOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await callBackendApi<Order[]>("agent.getOrders", {
        search: search.trim() || undefined,
        status,
      });
      setOrders(Array.isArray(res) ? res : []);
    } catch (err: any) {
      toast.error(err?.message || "Could not load orders");
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <PageHeader
        title="My Orders"
        description="View every customer order placed through your referral link."
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Search
          </label>
          <Input
            className="w-60"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Order ID or Customer"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Status
          </label>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="Placed">Placed</SelectItem>
              <SelectItem value="Packed">Packed</SelectItem>
              <SelectItem value="Shipped">Shipped</SelectItem>
              <SelectItem value="Out for Delivery">Out for Delivery</SelectItem>
              <SelectItem value="Delivered">Delivered</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {loading && <p className="mb-2 text-xs text-muted-foreground">Loading orders…</p>}

      <DataTable
        rows={orders}
        exportName="my-agent-orders"
        columns={[
          {
            key: "id",
            label: "Order ID",
            render: (o) => <span className="font-semibold">{o.id}</span>,
          },
          { key: "customerName", label: "Customer", render: (o) => o.customerName },
          {
            key: "items",
            label: "Qty (pcs)",
            exportValue: (o) => o.items.reduce((s, it) => s + it.quantity, 0),
            render: (o) => <span>{o.items.reduce((s, it) => s + it.quantity, 0)} pcs</span>,
          },
          { key: "createdAt", label: "Date", render: (o) => formatDateTime(o.createdAt) },
          {
            key: "total",
            label: "Order Total",
            exportType: "money",
            render: (o) => formatMoney(o.total),
          },
          {
            key: "agentCommissionTotal",
            label: "Your Commission",
            exportType: "money",
            render: (o) => (
              <span className="font-semibold text-admin-lime">
                {formatMoney(o.agentCommissionTotal ?? 0)}
              </span>
            ),
          },
          { key: "status", label: "Status", render: (o) => <StatusBadge status={o.status} /> },
        ]}
      />
    </>
  );
}

// ============================================================
// 6. AGENT EARNINGS & PAYOUTS PAGE (/agent/earnings)
// ============================================================

export function AgentEarningsPage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    summary: {
      totalCommissionEarned: number;
      pendingCommission: number;
      payableCommission: number;
      paidCommission: number;
    };
    commissions: AgentCommissionRow[];
    payouts: AgentPayoutRow[];
  } | null>(null);

  useEffect(() => {
    setLoading(true);
    void callBackendApi("agent.getEarnings")
      .then((res) => setData(res))
      .catch((err: any) => toast.error(err?.message || "Failed to load earnings"))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return <p className="text-sm text-muted-foreground">Loading earnings…</p>;
  }

  return (
    <>
      <PageHeader
        title="My Earnings & Payouts"
        description="Complete commission breakdown and manual payout history from Jersifit."
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Commission Earned"
          value={formatMoney(data.summary.totalCommissionEarned)}
          icon={TrendingUp}
          accent="teal"
        />
        <StatCard
          title="Pending Commission"
          value={formatMoney(data.summary.pendingCommission)}
          icon={Clock3}
          accent="orange"
        />
        <StatCard
          title="Payable Balance"
          value={formatMoney(data.summary.payableCommission)}
          icon={Wallet}
          accent="blue"
        />
        <StatCard
          title="Total Paid Out"
          value={formatMoney(data.summary.paidCommission)}
          icon={Check}
          accent="lime"
        />
      </div>

      <Tabs defaultValue="commissions" className="space-y-4">
        <TabsList>
          <TabsTrigger value="commissions">
            Commission History ({data.commissions.length})
          </TabsTrigger>
          <TabsTrigger value="payouts">Payout History ({data.payouts.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="commissions">
          <DataTable
            rows={data.commissions}
            exportName="my-commissions"
            columns={[
              {
                key: "orderId",
                label: "Order ID",
                render: (c) => <span className="font-semibold">{c.orderId}</span>,
              },
              { key: "productName", label: "Product", render: (c) => c.productName ?? "Item" },
              {
                key: "eligibleMarginPerUnit",
                label: "Margin / Unit",
                exportType: "money",
                render: (c) => formatMoney(c.eligibleMarginPerUnit),
              },
              { key: "quantity", label: "Qty", exportType: "number", render: (c) => c.quantity },
              {
                key: "agentCommission",
                label: "Your Commission (80%)",
                exportType: "money",
                render: (c) => (
                  <span className="font-semibold text-admin-lime">
                    {formatMoney(c.agentCommission)}
                  </span>
                ),
              },
              {
                key: "status",
                label: "Status",
                render: (c) => <CommissionBadge status={c.status} />,
              },
              { key: "createdAt", label: "Date", render: (c) => formatDateTime(c.createdAt) },
            ]}
          />
        </TabsContent>

        <TabsContent value="payouts">
          <DataTable
            rows={data.payouts}
            exportName="my-payouts"
            columns={[
              {
                key: "payoutDate",
                label: "Payout Date",
                render: (p) => new Date(p.payoutDate).toLocaleDateString("en-IN"),
              },
              {
                key: "amount",
                label: "Amount",
                exportType: "money",
                render: (p) => (
                  <span className="font-semibold text-admin-lime">{formatMoney(p.amount)}</span>
                ),
              },
              { key: "paymentMethod", label: "Method", render: (p) => p.paymentMethod ?? "—" },
              {
                key: "paymentReference",
                label: "UTR / Reference",
                render: (p) => p.paymentReference ?? "—",
              },
              { key: "notes", label: "Notes", render: (p) => p.notes ?? "—" },
            ]}
          />
        </TabsContent>
      </Tabs>
    </>
  );
}

// ============================================================
// 7. AGENT PROFILE PAGE (/agent/profile)
// ============================================================

export function AgentProfilePage() {
  const [agent, setAgent] = useState<SalesAgent | null>(null);

  useEffect(() => {
    void callBackendApi<SalesAgent>("agent.me")
      .then((res) => setAgent(res))
      .catch((err: any) => toast.error(err?.message || "Failed to load profile"));
  }, []);

  if (!agent) {
    return <p className="text-sm text-muted-foreground">Loading profile…</p>;
  }

  const referralUrl = getReferralUrl(agent.referralToken);

  return (
    <>
      <PageHeader
        title="My Profile"
        description="Your registered partner details, payout bank account, and referral link."
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="admin-panel">
          <CardHeader>
            <CardTitle className="text-base">Personal & Identity Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            <p>
              Full Name <span className="float-right font-semibold">{agent.fullName}</span>
            </p>
            <p>
              Agent ID <span className="float-right font-semibold">{agent.agentCode}</span>
            </p>
            <p>
              Phone <span className="float-right">{agent.phone}</span>
            </p>
            <p>
              Email <span className="float-right">{agent.email}</span>
            </p>
            <p>
              Address <span className="float-right">{agent.address || "—"}</span>
            </p>
            <p>
              Joining Date{" "}
              <span className="float-right">
                {new Date(agent.joiningDate).toLocaleDateString("en-IN")}
              </span>
            </p>
            <p>
              PAN (Masked) <span className="float-right font-mono">{agent.panMasked || "—"}</span>
            </p>
            <p>
              Aadhaar <span className="float-right font-mono">{agent.aadhaarMasked || "—"}</span>
            </p>
          </CardContent>
        </Card>

        <Card className="admin-panel">
          <CardHeader>
            <CardTitle className="text-base">Payout Bank & UPI Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            <p>
              Account Holder <span className="float-right">{agent.accountHolderName || "—"}</span>
            </p>
            <p>
              Account Number{" "}
              <span className="float-right font-mono">{agent.bankAccountMasked || "—"}</span>
            </p>
            <p>
              IFSC Code <span className="float-right font-mono">{agent.ifscCode || "—"}</span>
            </p>
            <p>
              Bank Name <span className="float-right">{agent.bankName || "—"}</span>
            </p>
            <p>
              Branch <span className="float-right">{agent.branchName || "—"}</span>
            </p>
            {agent.upiQrUrl && (
              <div className="pt-2">
                <p className="mb-1 text-muted-foreground">Registered UPI QR</p>
                <img
                  src={resolveMediaUrl(agent.upiQrUrl)}
                  alt="UPI QR"
                  className="h-32 w-32 rounded-xl border border-border object-contain bg-background p-1"
                />
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="admin-panel md:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Referral Link</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <code className="break-all text-xs">{referralUrl}</code>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => copyText(referralUrl, "Referral link")}
              >
                <Copy className="size-3.5" /> Copy
              </Button>
              <Button size="sm" onClick={() => shareReferralWhatsApp(referralUrl, agent.fullName)}>
                <MessageCircle className="size-3.5" /> Share via WhatsApp
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
