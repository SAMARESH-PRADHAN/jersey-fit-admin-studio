import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  ArrowLeft,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Check,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  CreditCard,
  Download,
  Eye,
  FileText,
  Gift,
  ImagePlus,
  Package,
  Pencil,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  FileSpreadsheet,
} from "lucide-react";
import { useAdmin } from "@/store/admin";
import { getCategories } from "@/lib/catalog";
import { DEFAULT_SETTINGS } from "@/store/admin";
import { KEYS } from "@/lib/storage";
import {
  AdminLogin,
  DataTable,
  type DataTableColumn,
  DeleteDialog,
  EmptyState,
  FamilyBadge,
  formatDateTime,
  formatMoney,
  ImageUpload,
  PageHeader,
  ProductEditor,
  SectionTabs,
  ShowcaseEditor,
  StatCard,
  StatusBadge,
} from "@/components/admin/shared";
// import { RuleEditor } from "@/components/admin/rule-editor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  AdminSettings,
  CategoryRegistryItem,
  Coupon,
  Order,
  OrderStatus,
  Product,
  ProductFamily,
  ProductSection,
  ShowcaseCustomer,
  OrderItem,
} from "@/types";
import { callBackendApi, resolveMediaUrl } from "@/lib/api-client";
import { downloadExcel } from "@/lib/excel-export";
import { downloadInvoice, toInvoiceOrder } from "@/lib/invoice";
import { downloadProductionSheet } from "@/lib/production-sheet";

const COLORS = [
  "var(--admin-blue)",
  "var(--admin-orange)",
  "var(--admin-lime)",
  "var(--admin-teal)",
  "var(--admin-chart-5)",
];
const sections: ProductSection[] = [
  "Custom Team Jersey",
  "Custom Premium Collection",
  "Sports Top Wear",
  "Winter Sports Wear",
];
const statuses: OrderStatus[] = ["Placed", "Packed", "Shipped", "Out for Delivery", "Delivered"];
const percentDiscount = (product: Product) => Math.round((1 - product.price / product.mrp) * 100);

export function LoginPage() {
  return <AdminLogin />;
}

export function DashboardPage() {
  const { orders, customers, products, payments } = useAdmin();
  const [period, setPeriod] = useState("Daily");
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === "Weekly") start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  if (period === "Monthly") start.setDate(1);
  const periodOrders = orders.filter((order) => new Date(order.createdAt) >= start);
  const revenue = periodOrders.reduce((sum, order) => sum + order.total, 0);
  const balance = periodOrders.reduce((sum, order) => sum + order.balancePaid, 0);
  const pending = periodOrders.filter((order) => order.status !== "Delivered").length;
  const statusesData = statuses.map((status, index) => ({
    name: status,
    value: periodOrders.filter((order) => order.status === status).length,
    color: COLORS[index],
  }));
  const sectionData = sections.map((section) => ({
    name: section.replace("Custom ", ""),
    revenue: periodOrders
      .filter((order) => order.items.some((item) => item.section === section))
      .reduce((sum, order) => sum + order.total, 0),
  }));
  const bucketCount =
    period === "Daily"
      ? 24
      : period === "Weekly"
        ? 7
        : new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const revenueTrend = Array.from({ length: bucketCount }, (_, index) => {
    const label =
      period === "Daily"
        ? `${String(index).padStart(2, "0")}:00`
        : period === "Weekly"
          ? (["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][index] ?? "")
          : String(index + 1);
    const rows = periodOrders.filter((order) => {
      const date = new Date(order.createdAt);
      return period === "Daily"
        ? date.getHours() === index
        : period === "Weekly"
          ? (date.getDay() + 6) % 7 === index
          : date.getDate() === index + 1;
    });
    return {
      name: label,
      revenue: rows.reduce((sum, order) => sum + order.total, 0),
      orders: rows.length,
    };
  });
  const topProducts = products
    .map((product) => ({
      ...product,
      count: orders.reduce(
        (sum, order) =>
          sum +
          order.items
            .filter((item) => item.productId === product.id)
            .reduce((itemSum, item) => itemSum + item.quantity, 0),
        0,
      ),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  return (
    <>
      <PageHeader
        title="Good morning, team"
        description="Your store at a glance. Here’s what’s happening across Jersifit."
        action={
          <>
            <Link to="/admin/products/new">
              <Button>
                <Plus className="size-4" />
                Add product
              </Button>
            </Link>
            <Link to="/admin/order-status">
              <Button variant="outline">
                <Truck className="size-4" />
                Update status
              </Button>
            </Link>
          </>
        }
      />
      <div className="mb-4 flex items-center justify-between">
        <p className="text-xs text-muted-foreground">Showing {period.toLowerCase()} performance</p>
        <SectionTabs options={["Daily", "Weekly", "Monthly"]} value={period} onChange={setPeriod} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[
          ["Total revenue", formatMoney(revenue), "12.8%", CircleDollarSign, "blue"],
          ["Orders", String(orders.length), "8.2%", ShoppingBag, "orange"],
          ["Customers", String(customers.length), "14.6%", Users, "teal"],
          [
            "Average order value",
            formatMoney(orders.length ? revenue / orders.length : 0),
            "4.1%",
            TrendingUp,
            "lime",
          ],
          ["Pending orders", String(pending), undefined, Clock3, "orange"],
          ["Advance balance pending", formatMoney(balance), undefined, Wallet, "blue"],
        ].map(([title, value, change, icon, accent]) => (
          <StatCard
            key={String(title)}
            title={String(title)}
            value={String(value)}
            change={typeof change === "string" ? change : undefined}
            icon={icon as typeof TrendingUp}
            accent={accent as "blue" | "orange" | "lime" | "teal"}
            foot={
              title === "Pending orders"
                ? "Awaiting delivery"
                : title === "Advance balance pending"
                  ? `${orders.filter((order) => order.balancePaid > 0).length} balances due`
                  : undefined
            }
          />
        ))}
      </div>
      <div className="mt-5 grid gap-4 xl:grid-cols-[1.65fr_1fr]">
        <Card className="admin-panel">
          <CardHeader>
            <div>
              <CardTitle className="text-base">Revenue overview</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">{period} revenue and orders</p>
            </div>
          </CardHeader>
          <CardContent className="h-[280px] pt-3">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueTrend} margin={{ left: 2, right: 14, top: 8 }}>
                <defs>
                  <linearGradient id="rev-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--admin-blue)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="var(--admin-blue)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--admin-chart-grid)" vertical={false} />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  interval={period === "Monthly" ? 4 : period === "Daily" ? 3 : 0}
                  tick={{ fill: "var(--admin-muted)", fontSize: 10 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--admin-muted)", fontSize: 10 }}
                  tickFormatter={(value: number) => `₹${value / 1000}k`}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--admin-card)",
                    border: "1px solid var(--admin-border)",
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="var(--admin-blue)"
                  strokeWidth={2.5}
                  fill="url(#rev-grad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="admin-panel">
          <CardHeader>
            <CardTitle className="text-base">Orders by status</CardTitle>
            <p className="text-xs text-muted-foreground">Live fulfilment snapshot</p>
          </CardHeader>
          <CardContent>
            <div className="relative h-[175px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusesData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={76}
                    paddingAngle={4}
                    stroke="none"
                  >
                    {statusesData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: "var(--admin-card)",
                      border: "1px solid var(--admin-border)",
                      borderRadius: 10,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-3xl">{orders.length}</span>
                <span className="text-[10px] text-muted-foreground">orders</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2">
              {statusesData.map((item) => (
                <div key={item.name} className="flex items-center gap-2 text-[11px]">
                  <span className="size-2 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="flex-1 text-muted-foreground">{item.name}</span>
                  <span className="font-semibold">{item.value}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card className="admin-panel">
          <CardHeader>
            <CardTitle className="text-base">Revenue by section</CardTitle>
            <p className="text-xs text-muted-foreground">
              Performance across all five store sections
            </p>
          </CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sectionData} margin={{ left: 0, right: 10, top: 8, bottom: 22 }}>
                <CartesianGrid stroke="var(--admin-chart-grid)" vertical={false} />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  interval={0}
                  angle={-12}
                  textAnchor="end"
                  tick={{ fill: "var(--admin-muted)", fontSize: 10 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--admin-muted)", fontSize: 10 }}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--admin-card)",
                    border: "1px solid var(--admin-border)",
                    borderRadius: 10,
                  }}
                />
                <Bar dataKey="revenue" radius={[5, 5, 0, 0]} fill="var(--admin-blue)" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="admin-panel">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">Top products</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">Best moving by units ordered</p>
            </div>
            <Link to="/admin/products" className="text-xs font-medium text-admin-blue">
              All products <ChevronRight className="inline size-3" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-1">
            {topProducts.map((product, index) => (
              <div
                key={product.id}
                className="flex items-center gap-3 border-b border-border/60 py-3 last:border-0"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-xs font-bold text-muted-foreground">
                  0{index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{product.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {product.count} units · {product.section}
                  </p>
                </div>
                <span className="text-sm font-semibold">{formatMoney(product.price)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card className="admin-panel">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">Recent orders</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">Latest activity in this period</p>
            </div>
            <Link to="/admin/orders" className="text-xs font-medium text-admin-blue">
              View all <ChevronRight className="inline size-3" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            <DataTable
              rows={periodOrders.slice(0, 8)}
              allRows={periodOrders}
              exportName="dashboard-orders"
              exportTitle="Dashboard · Orders in this period"
              columns={[
                {
                  key: "id",
                  label: "Order",
                  render: (item) => <span className="font-semibold">{item.id}</span>,
                },
                {
                  key: "date",
                  label: "Date",
                  exportOnly: true,
                  render: () => null,
                  exportValue: (item) => item.createdAt,
                  exportType: "date",
                },
                {
                  key: "customer",
                  label: "Customer",
                  render: (item) => <span>{item.customerName}</span>,
                  exportValue: (item) => item.customerName,
                },
                {
                  key: "family",
                  label: "Family",
                  render: (item) => (
                    <FamilyBadge family={item.items[0]?.family ?? "customisable"} />
                  ),
                  exportValue: (item) => item.items[0]?.family ?? "customisable",
                  exportType: "status",
                },
                {
                  key: "total",
                  label: "Total",
                  render: (item) => formatMoney(item.total),
                  exportType: "money",
                  exportTotal: true,
                },
                {
                  key: "status",
                  label: "Status",
                  render: (item) => <StatusBadge status={item.status} />,
                  exportType: "status",
                },
              ]}
            />
          </CardContent>
        </Card>
        <Card className="admin-panel">
          <CardHeader>
            <CardTitle className="text-base">Recent payments</CardTitle>
            <p className="text-xs text-muted-foreground">Latest collected and pending activity</p>
          </CardHeader>
          <CardContent className="space-y-3">
            {payments
              .filter((payment) => new Date(payment.date) >= start)
              .slice(0, 6)
              .map((payment) => (
                <div key={payment.id} className="flex items-center gap-3">
                  <div className="flex size-8 items-center justify-center rounded-lg bg-admin-teal/10 text-admin-teal">
                    <CreditCard className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium">{payment.customerName}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {payment.orderId} · {payment.method}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold">{formatMoney(payment.amount)}</p>
                    <StatusBadge status={payment.status} />
                  </div>
                </div>
              ))}
            <Link to="/admin/payments">
              <Button variant="outline" size="sm" className="mt-2 w-full">
                All payments
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export function ProductsPage() {
  const { products, saveProduct, deleteProduct, deleteProducts, categories } = useAdmin();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [family, setFamily] = useState("all");
  const [section, setSection] = useState("all");
  const [category, setCategory] = useState("all");
  const [subCategory, setSubCategory] = useState("all");
  const [view, setView] = useState("table");

  const [editing, setEditing] = useState<Product | null | "new">(null);
  const [copyDraft, setCopyDraft] = useState<Product | undefined>(undefined);
  const [selected, setSelected] = useState<string[]>([]);

  const selectedCategory = categories.find((item) => item.slug === category);
  const subCategoryOptions = selectedCategory?.subcategories ?? [];
  // const filtered = products.filter(
  //   (product) =>
  //     `${product.name} ${product.code} ${product.category} ${product.subCategory ?? ""}`
  //       .toLowerCase()
  //       .includes(search.toLowerCase()) &&
  //     (family === "all" || product.family === family) &&
  //     (section === "all" || product.section === section) &&
  //     (category === "all" || product.category === category),
  // );
  const filtered = products.filter(
    (product) =>
      `${product.name} ${product.code} ${product.category} ${product.subCategory ?? ""}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (family === "all" || product.family === family) &&
      (section === "all" || product.section === section) &&
      (category === "all" || product.category === category) &&
      (subCategory === "all" ||
        (subCategory === "__none__" ? !product.subCategory : product.subCategory === subCategory)),
  );
  const save = async (product: Product) => {
    const exists = products.some((item) => item.id === product.id);
    try {
      await saveProduct(product);
      setEditing(null);
      setCopyDraft(undefined);
      toast.success(exists ? "Product updated successfully." : "Product added successfully.");
    } catch (err: any) {
      toast.error(
        err?.message || "Could not save this product. Please check the product code and try again.",
      );
      throw err; // keep form open so admin can fix the code
    }
  };
  const openCopy = (item: Product) => {
    setCopyDraft({
      ...item,
      id: `product-${Date.now()}`,
      code: "", // empty — admin must set
      images: [], // empty — admin must upload
    });
    setEditing("new");
  };
  const removeSelected = async () => {
    try {
      await deleteProducts(selected);
      setSelected([]);
      toast.success("Selected products deleted successfully.");
    } catch (err: any) {
      toast.error(err?.message || "Could not delete the selected products. Please try again.");
    }
  };

  const columns: DataTableColumn<Product>[] = [
    {
      key: "code",
      label: "Code",
      exportOnly: true,
      render: () => null,
    },
    {
      key: "product",
      label: "Product",
      exportValue: (item) => item.name,
      render: (item: Product) => (
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
            {item.images[0] ? (
              <img src={item.images[0]} alt="" className="size-full object-cover" />
            ) : (
              <Package className="size-4 text-muted-foreground" />
            )}
          </div>
          <div>
            <p className="font-semibold">{item.name}</p>
            <p className="text-[10px] text-muted-foreground">{item.code}</p>
          </div>
        </div>
      ),
    },
    {
      key: "family",
      label: "Family",
      render: (item: Product) => <FamilyBadge family={item.family} />,
      exportType: "status",
    },
    {
      key: "section",
      label: "Section",
      render: (item: Product) => <span className="text-xs">{item.section}</span>,
    },
    {
      key: "category",
      label: "Category",
      exportValue: (item) =>
        item.subCategory ? `${item.category} · ${item.subCategory}` : item.category,
      render: (item: Product) => (
        <span className="text-xs">
          {item.category}
          {item.subCategory ? ` · ${item.subCategory}` : ""}
        </span>
      ),
    },
    {
      key: "price",
      label: "Price / MRP",
      exportType: "money",
      render: (item: Product) => (
        <span className="font-medium">
          {formatMoney(item.price)}{" "}
          <span className="text-xs text-muted-foreground line-through">
            {formatMoney(item.mrp)}
          </span>
          <Badge
            variant="outline"
            className="ml-2 border-admin-lime/20 bg-admin-lime/10 text-admin-lime"
          >
            {percentDiscount(item)}% off
          </Badge>
        </span>
      ),
    },
    {
      key: "mrp",
      label: "MRP",
      exportOnly: true,
      exportType: "money",
      render: () => null,
    },
    {
      key: "discount",
      label: "Discount %",
      exportOnly: true,
      exportType: "percent",
      exportValue: (item) => percentDiscount(item),
      render: () => null,
    },
    {
      key: "moq",
      label: "MOQ",
      exportValue: (item) => (item.family === "customisable" ? "5 pcs" : "1–3 pcs"),
      render: (item: Product) => (
        <span>{item.family === "customisable" ? "5 pcs" : "1–3 pcs"}</span>
      ),
    },
    {
      key: "active",
      label: "Status",
      exportOnly: true,
      exportType: "status",
      exportValue: (item) => (item.active ? "Active" : "Paused"),
      render: () => null,
    },
    {
      key: "actions",
      label: "Actions",
      render: (item: Product) => (
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={`Edit ${item.name}`}
            onClick={(event) => {
              event.stopPropagation();
              setEditing(item);
            }}
          >
            <Pencil className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={`Duplicate ${item.name}`}
            onClick={(event) => {
              event.stopPropagation();
              openCopy(item);
            }}
          >
            <FileText className="size-3.5" />
          </Button>

          <DeleteDialog
            title={`Delete ${item.name}?`}
            onConfirm={() => {
              void (async () => {
                try {
                  await deleteProduct(item.id);
                  toast.success("Product deleted successfully.");
                } catch (err: any) {
                  toast.error(err?.message || "Could not delete this product. Please try again.");
                }
              })();
            }}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 text-destructive"
              aria-label={`Delete ${item.name}`}
              onClick={(event) => event.stopPropagation()}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </DeleteDialog>
        </div>
      ),
    },
  ];
  return (
    <>
      <PageHeader
        title="Products"
        description="Manage pricing and products across custom jerseys, teamwear and ready-to-wear."
        action={
          <Button onClick={() => setEditing("new")}>
            <Plus className="size-4" />
            Add product
          </Button>
        }
      />
      <div className="mb-4 flex flex-col gap-3 rounded-xl border border-border/75 bg-card/60 p-3 sm:flex-row sm:items-center">
        <div className="relative min-w-[190px] flex-1">
          <label htmlFor="product-search">Search Products</label>
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-9"
            placeholder="Search name, code or category"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Family
          </label>
          <Select value={family} onValueChange={setFamily}>
            <SelectTrigger className="w-full sm:w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All families</SelectItem>
              <SelectItem value="customisable">Customisable</SelectItem>
              <SelectItem value="readymade">Readymade</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {/* <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            All Sections
          </label>
          <Select value={section} onValueChange={setSection}>
            <SelectTrigger className="w-full sm:w-[220px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sections</SelectItem>
              {sections.map((item) => (
                <SelectItem value={item} key={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div> */}
        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Category
          </label>
          <Select
            value={category}
            onValueChange={(value) => {
              setCategory(value);
              setSubCategory("all"); // reset subcategory when category changes
            }}
          >
            <SelectTrigger className="w-full sm:w-[180px]">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {categories
                .filter(
                  (item) =>
                    item.type !== "custom-tshirt" &&
                    item.section !== "Custom Your Design" &&
                    item.slug !== "custom-tshirt",
                )
                .map((item) => (
                  <SelectItem key={item.slug} value={item.slug}>
                    {item.label}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Subcategory
          </label>
          <Select value={subCategory} onValueChange={setSubCategory} disabled={category === "all"}>
            <SelectTrigger className="w-full sm:w-[180px]">
              <SelectValue placeholder="Subcategory" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All subcategories</SelectItem>
              {category !== "all" && subCategoryOptions.length === 0 ? (
                <SelectItem value="__none__">No subcategory</SelectItem>
              ) : (
                subCategoryOptions.map((item) => (
                  <SelectItem key={item.slug} value={item.slug}>
                    {item.label}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        </div>
        <SectionTabs options={["table", "grid"]} value={view} onChange={setView} />
      </div>
      {selected.length > 0 && (
        <div className="mb-3 flex items-center gap-3">
          <span className="text-xs text-muted-foreground">{selected.length} selected</span>
          <DeleteDialog
            title={`Delete ${selected.length} selected product${selected.length === 1 ? "" : "s"}?`}
            onConfirm={removeSelected}
          >
            <Button variant="destructive" size="sm">
              <Trash2 className="size-3.5" />
              Delete selected
            </Button>
          </DeleteDialog>
        </div>
      )}
      {view === "table" ? (
        <DataTable
          rows={filtered}
          allRows={products}
          exportName="products"
          exportTitle="Products catalogue"
          searchText={`${search}|${family}|${category}|${subCategory}`}
          columns={columns}
          onRowClick={(product) =>
            void navigate({ to: "/admin/products/$productId", params: { productId: product.id } })
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((product) => (
            <Card key={product.id} className="admin-panel overflow-hidden">
              <div className="flex aspect-[16/8] items-center justify-center bg-muted/40">
                {product.images[0] ? (
                  <img
                    src={product.images[0]}
                    className="size-full object-cover"
                    alt={product.name}
                  />
                ) : (
                  <Package className="size-8 text-muted-foreground" />
                )}
              </div>
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-semibold">{product.name}</p>
                    <p className="text-xs text-muted-foreground">{product.code}</p>
                  </div>
                  <FamilyBadge family={product.family} />
                </div>
                <p className="mt-3 text-sm font-semibold">
                  {formatMoney(product.price)}{" "}
                  <span className="text-xs font-normal text-muted-foreground line-through">
                    {formatMoney(product.mrp)}
                  </span>
                </p>
                <div className="mt-4 flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setEditing(product)}>
                    Edit
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {editing && (
        <ProductEditor
          key={editing === "new" ? (copyDraft?.id ?? "new") : editing.id}
          product={editing === "new" ? undefined : editing}
          initialDraft={editing === "new" ? copyDraft : undefined}
          onSave={save}
          onClose={() => {
            setEditing(null);
            setCopyDraft(undefined);
          }}
        />
      )}
    </>
  );
}

export function ProductNewPage() {
  return <ProductsPage />;
}
export function ProductDetailPage() {
  const { products, saveProduct } = useAdmin();
  const pathname = useLocation().pathname;
  const id = pathname.split("/").at(-1);
  const product = products.find((item) => item.id === id);
  const [editor, setEditor] = useState(false);
  if (!product)
    return (
      <>
        <PageHeader
          title="Product not found"
          description="This product is not in the current catalog."
        />
        <Link to="/admin/products">
          <Button variant="outline">Back to products</Button>
        </Link>
      </>
    );
  return (
    <>
      <PageHeader
        title={product.name}
        description={`${product.code} · ${product.section}`}
        action={
          <Button onClick={() => setEditor(true)}>
            <Pencil className="size-4" />
            Edit product
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <Card className="admin-panel">
          <CardContent className="p-6">
            <FamilyBadge family={product.family} />
            <p className="mt-5 font-display text-4xl">{formatMoney(product.price)}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              MRP {formatMoney(product.mrp)} · {percentDiscount(product)}% off
            </p>
            <div className="mt-6 space-y-3 text-sm">
              <p>
                Section <span className="float-right text-muted-foreground">{product.section}</span>
              </p>
              <p>
                Category{" "}
                <span className="float-right text-muted-foreground">{product.category}</span>
              </p>
              <p>
                MOQ{" "}
                <span className="float-right text-muted-foreground">
                  {product.family === "customisable" ? 5 : 1} pcs
                </span>
              </p>
              <p>
                Rating <span className="float-right text-muted-foreground">★ {product.rating}</span>
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="admin-panel">
          <CardHeader>
            <CardTitle className="text-base">Product description</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {product.description || "No description yet."}
            </p>
            <p className="mt-5 text-sm">{product.material}</p>
          </CardContent>
        </Card>
      </div>
      {editor && (
        <ProductEditor
          product={product}
          onSave={async (updated) => {
            try {
              await saveProduct(updated);
              setEditor(false);
              toast.success("Product updated successfully.");
            } catch (err: any) {
              toast.error(err?.message || "Could not update this product. Please try again.");
              throw err;
            }
          }}
          onClose={() => setEditor(false)}
        />
      )}
    </>
  );
}

export function CategoriesPage() {
  const { categories, setCategories, products } = useAdmin();
  const [dialog, setDialog] = useState(false);
  const [editing, setEditing] = useState<CategoryRegistryItem | null>(null);
  const [label, setLabel] = useState("");
  const [slug, setSlug] = useState("");
  const [family, setFamily] = useState<ProductFamily>("customisable");
  const [section, setSection] = useState<ProductSection>(sections[0] ?? "Custom Team Jersey");
  const [subcats, setSubcats] = useState("");
  const openNew = () => {
    setEditing(null);
    setLabel("");
    setSlug("");
    setFamily("customisable");
    setSection(sections[0] ?? "Custom Team Jersey");
    setSubcats("");
    setDialog(true);
  };
  const save = () => {
    if (!label.trim() || !slug.trim()) {
      toast.error("Add a category name and slug");
      return;
    }
    const entry: CategoryRegistryItem = {
      slug: slug.toLowerCase().replaceAll(" ", "-"),
      label,
      family,
      section,
      image: editing?.image ?? "",
      description: editing?.description ?? "",
      type:
        family === "readymade"
          ? "readymade"
          : section === "Custom Premium Collection"
            ? "premium"
            : section === "Custom Your Design"
              ? "custom-tshirt"
              : "custom",
      subcategories: subcats
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
        .map((item) => ({ slug: item.toLowerCase().replaceAll(" ", "-"), label: item })),
    };
    setCategories(
      editing
        ? categories.map((category) => (category.slug === editing.slug ? entry : category))
        : [...categories, entry],
    );
    setDialog(false);
    toast.success(editing ? "Category updated" : "Category added");
  };
  return (
    <>
      <PageHeader
        title="Categories"
        description="Organize products and subcategories without mixing the two product families."
        action={
          <Button onClick={openNew}>
            <Plus className="size-4" />
            Add category
          </Button>
        }
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {categories.map((category) => (
          <Card key={category.slug} className="admin-panel">
            <CardContent className="p-5">
              <div className="flex items-start justify-between">
                <div className="flex size-10 items-center justify-center rounded-xl bg-admin-blue/10 text-admin-blue">
                  <Package className="size-5" />
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Edit ${category.label}`}
                    onClick={() => {
                      setEditing(category);
                      setLabel(category.label);
                      setSlug(category.slug);
                      setFamily(category.family);
                      setSection(category.section);
                      setSubcats(category.subcategories.map((item) => item.label).join(", "));
                      setDialog(true);
                    }}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <DeleteDialog
                    title={`Delete ${category.label}?`}
                    onConfirm={() => {
                      if (products.some((product) => product.category === category.slug)) {
                        toast.error("Reassign or remove this category’s products first.");
                        return;
                      }
                      setCategories(categories.filter((item) => item.slug !== category.slug));
                      toast.success("Category deleted");
                    }}
                  >
                    <Button variant="ghost" size="icon" aria-label={`Delete ${category.label}`}>
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </DeleteDialog>
                </div>
              </div>
              <h3 className="mt-4 font-semibold">{category.label}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{category.section}</p>
              <div className="mt-3 flex items-center justify-between">
                <FamilyBadge family={category.family} />
                <span className="text-xs text-muted-foreground">
                  {products.filter((product) => product.category === category.slug).length} products
                </span>
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {category.subcategories.map((item) => (
                  <Badge key={item.slug} variant="secondary" className="font-normal">
                    {item.label}
                  </Badge>
                ))}
                {category.subcategories.length === 0 && (
                  <span className="text-xs text-muted-foreground">No subcategories</span>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="admin-dialog">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit category" : "New category"}</DialogTitle>
            <DialogDescription>
              Family can be viewed, but product rules remain fixed by family.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="Name">
              <Input
                value={label}
                onChange={(event) => {
                  setLabel(event.target.value);
                  if (!editing) setSlug(event.target.value.toLowerCase().replaceAll(" ", "-"));
                }}
              />
            </Field>
            <Field label="Slug">
              <Input value={slug} onChange={(event) => setSlug(event.target.value)} />
            </Field>
            <Field label="Section">
              <Select
                value={section}
                onValueChange={(value) => setSection(value as ProductSection)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {sections.map((item) => (
                    <SelectItem value={item} key={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Family">
              <Select value={family} onValueChange={(value) => setFamily(value as ProductFamily)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="customisable">Customisable</SelectItem>
                  <SelectItem value="readymade">Readymade</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Subcategories · comma separated">
              <Input
                value={subcats}
                onChange={(event) => setSubcats(event.target.value)}
                placeholder="Round neck, Polo neck"
              />
            </Field>
            <Button onClick={save} className="w-full">
              Save category
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
function mapServerOrder(o: any): Order {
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
        ? {
            name: i.rosterFileName,
            mime: "",
            dataUrl: resolveMediaUrl(i.rosterFileUrl),
          }
        : i.rosterFileUrl
          ? {
              name: "roster-file",
              mime: "",
              dataUrl: resolveMediaUrl(i.rosterFileUrl),
            }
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
export function OrdersPage() {
  const PAGE_SIZE = 8;

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [family, setFamily] = useState("all");
  const [mode, setMode] = useState("all");
    const [orderSource, setOrderSource] = useState("all");
  const [agentQuery, setAgentQuery] = useState("");
  const [debouncedAgentQuery, setDebouncedAgentQuery] = useState("");
  const [commissionStatus, setCommissionStatus] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(0); // 0-based for DataTable

  const [rows, setRows] = useState<Order[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  // Debounce search so we don't hit API on every keypress
   useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setDebouncedAgentQuery(agentQuery.trim());
    }, 350);
    return () => window.clearTimeout(t);
  }, [search, agentQuery]);

  // Reset to first page when any filter changes
   useEffect(() => {
    setPage(0);
  }, [debouncedSearch, status, family, mode, orderSource, debouncedAgentQuery, commissionStatus, dateFrom, dateTo]);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await callBackendApi<{
        orders: any[];
        total: number;
        page: number;
        pageSize: number;
        totalPages: number;
      }>("admin.orders.list", {
         page: page + 1, // API is 1-based
        pageSize: PAGE_SIZE,
        search: debouncedSearch || undefined,
        status,
        family,
        mode,
        orderSource,
        agentQuery: debouncedAgentQuery || undefined,
        commissionStatus,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });

      const list = Array.isArray(res?.orders) ? res.orders.map(mapServerOrder) : [];
      setRows(list);
      setTotal(typeof res?.total === "number" ? res.total : list.length);
    } catch (err) {
      console.error(err);
      toast.error("Could not load orders");
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, status, family, mode, orderSource, debouncedAgentQuery, commissionStatus, dateFrom, dateTo]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);
  // The table only holds one page (8 rows). For Excel, walk every page
  // of 50 (the backend maximum) so the file has all matching orders.
  const loadOrdersForExport = useCallback(
    async (scope: "filtered" | "all") => {
           const filters =
        scope === "all"
          ? {}
          : {
              search: debouncedSearch || undefined,
              status,
              family,
              mode,
              orderSource,
              agentQuery: debouncedAgentQuery || undefined,
              commissionStatus,
              dateFrom: dateFrom || undefined,
              dateTo: dateTo || undefined,
            };
      const all: Order[] = [];
      for (let p = 1; ; p++) {
        const res = await callBackendApi<{ orders: any[]; totalPages: number }>(
          "admin.orders.list",
          { ...filters, page: p, pageSize: 50 },
        );
        const list = Array.isArray(res?.orders) ? res.orders.map(mapServerOrder) : [];
        all.push(...list);
        if (list.length === 0 || p >= (res?.totalPages ?? 1)) break;
      }
      return all;
    },
    [debouncedSearch, status, family, mode, orderSource, debouncedAgentQuery, commissionStatus, dateFrom, dateTo],
  );
  return (
    <>
      <PageHeader
        title="Orders"
        description="Review every customisable and readymade order from placed to delivered."
      />
      <div className="mb-4 flex flex-wrap items-end gap-3">
  <div className="space-y-1">
    <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
      Search
    </label>
    <Input
      className="w-full sm:w-64"
      value={search}
      onChange={(event) => setSearch(event.target.value)}
      placeholder="Search order or customer"
    />
  </div>

  <div className="space-y-1">
    <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
      Status
    </label>
    <FilterSelect
      value={status}
      onChange={setStatus}
      options={["all", ...statuses]}
    />
  </div>

  <div className="space-y-1">
    <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
      Family
    </label>
    <FilterSelect
      value={family}
      onChange={setFamily}
      options={["all", "customisable", "readymade"]}
    />
  </div>

  <div className="space-y-1">
    <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
      Payment mode
    </label>
    <FilterSelect
      value={mode}
      onChange={setMode}
      options={["all", "full", "advance"]}
    />
  </div>
    <div className="space-y-1">
    <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
      Order source
    </label>
    <FilterSelect
      value={orderSource}
      onChange={setOrderSource}
      options={["all", "normal", "agent"]}
    />
  </div>

  <div className="space-y-1">
    <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
      Agent name / code
    </label>
    <Input
      className="w-full sm:w-44"
      value={agentQuery}
      onChange={(event) => setAgentQuery(event.target.value)}
      placeholder="e.g. AG-1001"
    />
  </div>

  <div className="space-y-1">
    <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
      Commission status
    </label>
    <FilterSelect
      value={commissionStatus}
      onChange={setCommissionStatus}
      options={["all", "pending", "payable", "paid", "reversed"]}
    />
  </div>

  <div className="space-y-1">
    <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
      From date
    </label>
    <Input
      type="date"
      className="w-36"
      value={dateFrom}
      onChange={(event) => setDateFrom(event.target.value)}
    />
  </div>

  <div className="space-y-1">
    <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
      To date
    </label>
    <Input
      type="date"
      className="w-36"
      value={dateTo}
      onChange={(event) => setDateTo(event.target.value)}
    />
  </div>
</div>

      {loading ? <p className="mb-2 text-xs text-muted-foreground">Loading orders…</p> : null}

      <DataTable
        rows={rows}
        loadExportRows={loadOrdersForExport}
        exportName="orders"
        exportTitle="Orders"
        searchText={`${debouncedSearch}|${status}|${family}|${mode}|${orderSource}|${debouncedAgentQuery}|${commissionStatus}|${dateFrom}|${dateTo}`}
        serverTotal={total}
        serverPage={page}
        onServerPageChange={setPage}
        pageSize={PAGE_SIZE}
        emptyTitle="No matching orders"
        emptyDetail="Try changing status, family, payment mode, or search."
        columns={[
          {
            key: "id",
            label: "Order",
            render: (order) => <span className="font-semibold">{order.id}</span>,
          },
          {
            key: "customer",
            label: "Customer",
            exportValue: (order) => order.customerName,
            render: (order) => (
              <div>
                <p className="font-medium">{order.customerName}</p>
                <p className="text-[10px] text-muted-foreground">{order.customerEmail}</p>
              </div>
            ),
          },
          { key: "customerEmail", label: "Email", exportOnly: true, render: () => null },
          { key: "customerPhone", label: "Phone", exportOnly: true, render: () => null },
          {
            key: "city",
            label: "City",
            exportOnly: true,
            render: () => null,
            exportValue: (order) => order.address?.city,
          },
                  {
          key: "orderSource",
          label: "Source",
          exportValue: (order) =>
            order.orderSource === "agent"
              ? `Agent Order (${order.agentCode ?? ""})`
              : "Normal Order",
          render: (order) =>
            order.orderSource === "agent" ? (
              <div>
                <Badge variant="outline" className="border-admin-blue/40 bg-admin-blue/15 text-admin-blue">
                  Agent Order
                </Badge>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {order.agentName ?? "—"} ({order.agentCode ?? ""})
                </p>
              </div>
            ) : (
              <Badge variant="outline">Normal Order</Badge>
            ),
        },
        {
          key: "agentCommissionTotal",
          label: "Commission",
          exportType: "money",
          exportValue: (order) => order.agentCommissionTotal ?? 0,
          render: (order) =>
            order.orderSource === "agent" ? (
              <div>
                <p className="text-xs font-semibold text-admin-lime">
                  {formatMoney(order.agentCommissionTotal ?? 0)}
                </p>
                <p className="text-[10px] capitalize text-muted-foreground">
                  {order.commissionStatus ?? "pending"}
                </p>
              </div>
            ) : (
              <span className="text-xs text-muted-foreground">—</span>
            ),
        },
          {
            key: "family",
            label: "Family",
            exportValue: (order) => order.items[0]?.family ?? "customisable",
            exportType: "status",
            render: (order) => <FamilyBadge family={order.items[0]?.family ?? "customisable"} />,
          },
          {
            key: "qty",
            label: "Qty (pcs)",
            exportOnly: true,
            exportType: "number",
            exportTotal: true,
            render: () => null,
            exportValue: (order) => order.items.reduce((sum, item) => sum + item.quantity, 0),
          },
          {
            key: "date",
            label: "Date",
            exportValue: (order) => order.createdAt,
            exportType: "datetime",
            render: (order) => formatDateTime(order.createdAt),
          },
          {
            key: "payment",
            label: "Payment",
            exportValue: (order) => {
              const status =
                order.balancePaid > 0
                  ? "Advance (pending)"
                  : order.payMode === "advance"
                    ? "Advance (fully paid)"
                    : "Full";
              return `${order.paymentMethod} · ${status}`;
            },
            render: (order) => {
              const status =
                order.balancePaid > 0
                  ? "Advance (pending)"
                  : order.payMode === "advance"
                    ? "Advance (fully paid)"
                    : "Full";
              return (
                <span
                  className={order.balancePaid > 0 ? "text-destructive font-medium" : undefined}
                >
                  {order.paymentMethod} · {status}
                </span>
              );
            },
          },
          {
            key: "subtotal",
            label: "Subtotal",
            exportOnly: true,
            exportType: "money",
            exportTotal: true,
            render: () => null,
          },
          {
            key: "discount",
            label: "Discount",
            exportOnly: true,
            exportType: "money",
            exportTotal: true,
            render: () => null,
          },
          {
            key: "gst",
            label: "GST",
            exportOnly: true,
            exportType: "money",
            exportTotal: true,
            render: () => null,
          },
          {
            key: "total",
            label: "Total",
            render: (order) => formatMoney(order.total),
            exportType: "money",
            exportTotal: true,
          },
          {
            key: "amountPaid",
            label: "Paid amount",
            exportType: "money",
            exportTotal: true,
            render: (order) => formatMoney(order.amountPaid ?? 0),
            exportValue: (order) => order.amountPaid ?? 0,
          },
          {
            key: "balancePaid",
            label: "Pending amount",
            exportType: "money",
            exportTotal: true,
            render: (order) => (
              <span
                className={order.balancePaid > 0 ? "text-destructive font-semibold" : undefined}
              >
                {formatMoney(order.balancePaid ?? 0)}
              </span>
            ),
            exportValue: (order) => order.balancePaid ?? 0,
          },
          {
            key: "status",
            label: "Status",
            render: (order) => <StatusBadge status={order.status} />,
            exportType: "status",
          },
          {
            key: "actions",
            label: "Actions",
            render: (order) => (
              <Link to="/admin/orders/$orderId" params={{ orderId: order.id }}>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label={`View order ${order.id}`}
                >
                  <Eye className="size-4" />
                </Button>
              </Link>
            ),
          },
        ]}
      />
    </>
  );
}
function dataUrlToBlob(dataUrl: string): Blob {
  const [head = "", body = ""] = dataUrl.split(",");
  const mime = head.match(/data:([^;,]+)/)?.[1] ?? "application/octet-stream";
  const raw = head.includes(";base64") ? atob(body) : decodeURIComponent(body);
  return new Blob([Uint8Array.from(raw, (c) => c.charCodeAt(0))], { type: mime });
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function saveAny(source: string, filename: string) {
  if (source.startsWith("data:")) saveBlob(dataUrlToBlob(source), filename);
  else window.open(source, "_blank", "noopener");
}

function imageExt(dataUrl: string) {
  const m = dataUrl.match(/^data:image\/([a-z0-9+]+)/i)?.[1]?.toLowerCase() ?? "png";
  return m === "jpeg" ? "jpg" : m === "svg+xml" ? "svg" : m;
}

const csvCell = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;

function buildRosterRows(item: OrderItem): Array<Array<string | number>> {
  const rows: Array<Array<string | number>> = [];
  let n = 1;
  if (item.sizeBreakdown?.length) {
    for (const s of item.sizeBreakdown) {
      const count = Math.max(s.qty, s.names?.length ?? 0, s.numbers?.length ?? 0);
      for (let i = 0; i < count; i++)
        rows.push([n++, s.size, s.names?.[i] ?? "", s.numbers?.[i] ?? ""]);
    }
  } else {
    const count = Math.max(item.names?.length ?? 0, item.numbers?.length ?? 0);
    for (let i = 0; i < count; i++)
      rows.push([n++, item.size, item.names?.[i] ?? "", item.numbers?.[i] ?? ""]);
  }
  return rows;
}
export function OrderDetailPage() {
  const { orders, updateOrderStatus, setOrders, setPayments, payments } = useAdmin();
  const id = useLocation().pathname.split("/").at(-1);
  const cachedOrder = orders.find((item) => item.id === id);
  const [liveOrder, setLiveOrder] = useState<Order | null>(null);
  const [note, setNote] = useState("");
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustMode, setAdjustMode] = useState<"full_reverse" | "partial_refund">("full_reverse");
  const [refundAmount, setRefundAmount] = useState("");
  const [adjustReason, setAdjustReason] = useState("");
  const [adjusting, setAdjusting] = useState(false);

  const refreshOrder = useCallback(async () => {
    if (!id) return;
    try {
      const res = await callBackendApi<any>("admin.orders.get", { id });
      if (res) setLiveOrder(mapServerOrder(res));
    } catch {
      // fall back to cached order
    }
  }, [id]);

  useEffect(() => {
    void refreshOrder();
  }, [refreshOrder]);

  const order = liveOrder ?? cachedOrder;
  if (!order)
    return (
      <>
        <PageHeader title="Order not found" description="This order is not in the demo record." />
        <Link to="/admin/orders">
          <Button variant="outline">
            <ArrowLeft className="size-4" />
            Back to orders
          </Button>
        </Link>
      </>
    );
  const custom = order.items.some((item) => item.family === "customisable");
  const saveFile = (name: string, data: string) => {
    const anchor = document.createElement("a");
    anchor.href = data;
    anchor.download = name;
    anchor.click();
  };

  return (
    <>
      <Link
        to="/admin/orders"
        className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to orders
      </Link>
      <PageHeader
        title={`Order ${order.id}`}
        description={`${order.customerName} · placed ${new Date(order.createdAt).toLocaleString("en-IN")}`}
        action={
          <>
            <Button
              variant="outline"
              onClick={() => {
                void downloadProductionSheet(order);
                toast.success("Production sheet downloaded");
              }}
            >
              <Download className="size-4" />
              Production PDF
            </Button>
            <Button
              onClick={() => {
                void downloadInvoice(toInvoiceOrder(order));
                toast.success("Invoice downloaded");
              }}
            >
              <FileText className="size-4" />
              Invoice
            </Button>
          </>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[1.4fr_0.9fr]">
        <div className="space-y-4">
          <Card className="admin-panel">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-base">Order items</CardTitle>
              <FamilyBadge family={order.items[0]?.family ?? "customisable"} />
            </CardHeader>
            <CardContent className="space-y-4">
              {order.items.map((item, index) => (
                <div
                  key={`${item.productId}-${index}`}
                  className="rounded-xl border border-border/70 p-4"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold">{item.productName}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {item.section} · {item.category}
                        {item.subCategory ? ` / ${item.subCategory}` : ""}
                      </p>
                    </div>
                    <span className="font-semibold">
                      {formatMoney(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                  {item.family === "readymade" ? (
                    <p className="mt-4 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                      Readymade, no customisation · {item.quantity} × {item.size}
                    </p>
                  ) : (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <p className="text-xs">
                        Print type{" "}
                        <span className="float-right text-muted-foreground">
                          {item.printType ?? "Sublimation Print"}
                        </span>
                      </p>
                      <div className="text-xs sm:col-span-2">
                        <p className="mb-1 font-medium">Quantity / size</p>
                        {item.sizeBreakdown && item.sizeBreakdown.length > 0 ? (
                          <ul className="space-y-1 text-muted-foreground">
                            {item.sizeBreakdown.map((s) => (
                              <li key={s.size}>
                                <span className="font-semibold text-foreground">
                                  {s.qty} × {s.size}
                                </span>
                                {s.names && s.names.length > 0 ? (
                                  <span>
                                    {" "}
                                    —{" "}
                                    {s.names
                                      .map(
                                        (n, idx) =>
                                          `${n}${s.numbers?.[idx] ? ` (#${s.numbers[idx]})` : ""}`,
                                      )
                                      .join(", ")}
                                  </span>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-muted-foreground">
                            {item.quantity} × {item.size}
                          </span>
                        )}
                      </div>

                      <p className="text-xs">
                        Add-ons{" "}
                        <span className="float-right text-muted-foreground">
                          {item.addOns?.join(", ") ?? "None"}
                        </span>
                      </p>
                      <p className="text-xs">
                        Bulk discount{" "}
                        <span className="float-right text-muted-foreground">
                          {item.discountPct ?? 0}%
                        </span>
                      </p>
                      {!(item.sizeBreakdown && item.sizeBreakdown.length > 0) && item.names && (
                        <p className="text-xs sm:col-span-2">
                          Names{" "}
                          <span className="text-muted-foreground">{item.names.join(", ")}</span>
                        </p>
                      )}
                      {!(item.sizeBreakdown && item.sizeBreakdown.length > 0) && item.numbers && (
                        <p className="text-xs sm:col-span-2">
                          Numbers{" "}
                          <span className="text-muted-foreground">{item.numbers.join(", ")}</span>
                        </p>
                      )}
                      {item.note && (
                        <p className="text-xs sm:col-span-2">
                          Note <span className="text-muted-foreground">{item.note}</span>
                        </p>
                      )}
                      {/* <p className="text-xs">
                        Customer logo / design{" "}
                        <span className="float-right">
                          {item.logoDataUrl ? (
                            <button
                              className="text-admin-blue"
                              onClick={() =>
                                saveFile(`${order.id}-design.jpg`, item.logoDataUrl ?? "")
                              }
                            >
                              Download image
                            </button>
                          ) : (
                            "—"
                          )}
                        </span>
                      </p> */}
                      {/* <p className="text-xs">
                        Roster file{" "}
                        <span className="float-right">
                          {item.rosterFile ? (
                            <button
                              className="text-admin-blue"
                              onClick={() =>
                                saveFile(
                                  item.rosterFile?.name ?? "roster",
                                  item.rosterFile?.dataUrl ?? "",
                                )
                              }
                            >
                              Download {item.rosterFile.name}
                            </button>
                          ) : (
                            <span title="No roster was uploaded">Unavailable</span>
                          )}
                        </span>
                      </p> */}
                      <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
                        {/* LOGO CARD */}
                        <div className="flex items-center gap-3 rounded-xl border border-admin-blue/25 bg-admin-blue/5 p-3">
                          <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/40">
                            {item.logoDataUrl ? (
                              <img
                                src={item.logoDataUrl}
                                alt="Customer logo"
                                className="size-full object-contain p-1"
                              />
                            ) : (
                              <ImagePlus className="size-5 text-muted-foreground" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold">Customer logo / design</p>
                            <p className="text-[11px] text-muted-foreground">
                              {item.logoDataUrl ? "Ready for printing" : "No logo uploaded"}
                            </p>
                            <Button
                              size="sm"
                              className="mt-2 h-8"
                              disabled={!item.logoDataUrl}
                              onClick={() =>
                                saveAny(
                                  item.logoDataUrl ?? "",
                                  `${order.id}-logo.${imageExt(item.logoDataUrl ?? "")}`,
                                )
                              }
                            >
                              <Download className="size-3.5" /> Download logo
                            </Button>
                          </div>
                        </div>

                        {/* ROSTER CARD */}
                        <div className="flex items-center gap-3 rounded-xl border border-admin-lime/25 bg-admin-lime/5 p-3">
                          <div className="flex size-16 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40">
                            <FileSpreadsheet className="size-6 text-admin-lime" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold">Team roster (names & numbers)</p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {item.rosterFile?.name ??
                                (item.names?.length ||
                                item.sizeBreakdown?.some((s) => s.names?.length)
                                  ? "Entered by customer"
                                  : "No roster provided")}
                            </p>
                            <div className="mt-2 flex flex-wrap gap-2">
                              <Button
                                size="sm"
                                className="h-8"
                                disabled={
                                  !(
                                    item.names?.length ||
                                    item.sizeBreakdown?.some((s) => s.names?.length)
                                  )
                                }
                                onClick={() =>
                                  void downloadExcel({
                                    fileName: `${order.id}-roster`,
                                    title: `Roster · ${order.id} · ${item.productName}`,
                                    subtitle: order.customerName,
                                    columns: [
                                      {
                                        header: "No.",
                                        value: (r) => r[0],
                                        type: "number",
                                        width: 8,
                                      },
                                      { header: "Size", value: (r) => r[1], width: 10 },
                                      { header: "Player Name", value: (r) => r[2], width: 28 },
                                      { header: "Jersey Number", value: (r) => r[3], width: 16 },
                                    ],
                                    rows: buildRosterRows(item),
                                  })
                                }
                              >
                                <Download className="size-3.5" /> Download Excel
                              </Button>
                              {item.rosterFile?.dataUrl ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8"
                                  onClick={() =>
                                    saveAny(
                                      item.rosterFile?.dataUrl ?? "",
                                      item.rosterFile?.name ?? "roster",
                                    )
                                  }
                                >
                                  Original file
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
          <Card className="admin-panel">
            <CardHeader>
              <CardTitle className="text-base">Status history</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {order.statusHistory.map((entry, index) => (
                  <div className="flex gap-3" key={`${entry.status}-${entry.date}-${index}`}>
                    <span className="mt-1 flex size-6 items-center justify-center rounded-full bg-admin-blue/10 text-admin-blue">
                      <Check className="size-3" />
                    </span>
                    <div>
                      <p className="text-sm font-medium">{entry.status}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(entry.date).toLocaleString("en-IN")}
                        {entry.note ? ` · ${entry.note}` : ""}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
        <div className="space-y-4">
          <Card className="admin-panel">
            <CardHeader>
              <CardTitle className="text-base">Customer & delivery</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="font-semibold">{order.customerName}</p>
              <p className="text-xs text-muted-foreground">
                {order.customerEmail} · {order.customerPhone}
              </p>
              <div className="border-t border-border/70 pt-3 text-xs leading-5 text-muted-foreground">
                {order.address.line}
                <br />
                {order.address.city}, {order.address.state} {order.address.pincode}
                {order.address.company && (
                  <>
                    <br />
                    {order.address.company} · GSTIN {order.address.gstin}
                  </>
                )}
              </div>
            </CardContent>
          </Card>
          <Card className="admin-panel">
            <CardHeader>
              <CardTitle className="text-base">Payment summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <p>
                Subtotal <span className="float-right">{formatMoney(order.subtotal)}</span>
              </p>
              <p>
                Discount {order.coupon && `· ${order.coupon}`}{" "}
                <span className="float-right">−{formatMoney(order.discount)}</span>
              </p>
              <p>
                GST ({order.gst ? "5" : "0"}%){" "}
                <span className="float-right">{formatMoney(order.gst)}</span>
              </p>
              <p className="border-t border-border/70 pt-3 text-sm font-semibold">
                Total <span className="float-right">{formatMoney(order.total)}</span>
              </p>
              <p>
                Paid · {order.paymentMethod} · {order.payMode}{" "}
                <span className="float-right">{formatMoney(order.amountPaid)}</span>
              </p>
              <p>
                Balance due <span className="float-right">{formatMoney(order.balancePaid)}</span>
              </p>
              {order.payMode === "advance" && order.balancePaid > 0 && (
                <Button
                  className="w-full"
                  onClick={() => {
                    const updated = orders.map((item) =>
                      item.id === order.id
                        ? {
                            ...item,
                            amountPaid: item.total,
                            balancePaid: 0,
                            updatedAt: new Date().toISOString(),
                          }
                        : item,
                    );
                    setOrders(updated);
                    setPayments([
                      {
                        id: `BAL-${order.id}`,
                        orderId: order.id,
                        customerName: order.customerName,
                        method: order.paymentMethod,
                        mode: order.payMode,
                        amount: order.balancePaid,
                        date: new Date().toISOString(),
                        status: "Collected",
                        demo: false,
                      },
                      ...payments,
                    ]);
                    toast.success("Balance marked as paid");
                  }}
                >
                  <Check className="size-4" />
                  Mark balance paid
                </Button>
              )}
            </CardContent>
          </Card>
                 {order.orderSource === "agent" && (
         <Card className="admin-panel">
           <CardHeader className="flex-row items-center justify-between">
             <CardTitle className="text-base">Agent & commission breakdown</CardTitle>
             <Badge variant="outline" className="border-admin-blue/40 bg-admin-blue/15 text-admin-blue">
               Agent Order
             </Badge>
           </CardHeader>
           <CardContent className="space-y-3 text-xs">
             <p>
               Agent{" "}
               <span className="float-right font-semibold">
                 {order.agentName ?? "—"} ({order.agentCode ?? "—"})
               </span>
             </p>
             <p>
               Commission status{" "}
               <span className="float-right font-semibold capitalize">
                 {order.commissionStatus ?? "pending"}
               </span>
             </p>
             <p>
               Agent commission (80%){" "}
               <span className="float-right font-semibold text-admin-lime">
                 {formatMoney(order.agentCommissionTotal ?? 0)}
               </span>
             </p>
             <p>
               Jersifit share (20%){" "}
               <span className="float-right font-semibold">
                 {formatMoney(order.companyCommissionTotal ?? 0)}
               </span>
             </p>

             <div className="space-y-2 border-t border-border/70 pt-3">
               <p className="font-semibold text-muted-foreground">Per-item price breakdown</p>
               {order.items.map((item, idx) => (
                 <div key={`${item.productId}-${idx}`} className="rounded-lg border border-border/60 p-2">
                   <p className="font-medium">{item.productName} × {item.quantity}</p>
                   <p className="text-[11px] text-muted-foreground">
                     Original: {formatMoney(item.originalUnitPrice ?? item.unitPrice)} · Agent:{" "}
                     {formatMoney(item.agentUnitPrice ?? item.unitPrice)} · Margin/unit:{" "}
                     {formatMoney(item.eligibleMarginPerUnit ?? 0)}
                   </p>
                 </div>
               ))}
             </div>

             {order.commissionStatus !== "paid" && order.commissionStatus !== "reversed" && (
               <Button
                 variant="outline"
                 className="w-full"
                 onClick={() => {
                   setAdjustReason("");
                   setRefundAmount("");
                   setAdjustOpen(true);
                 }}
               >
                 Refund / Reverse Commission
               </Button>
             )}
           </CardContent>
         </Card>
       )}
          <Card className="admin-panel">
            <CardHeader>
              <CardTitle className="text-base">Update status</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Select
                value={order.status}
                onValueChange={(value) => updateOrderStatus(order.id, value as OrderStatus, note)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {statuses.map((item) => (
                    <SelectItem value={item} key={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Add an optional note"
              />
              <Button
                className="w-full"
                onClick={() => {
                  updateOrderStatus(order.id, order.status, note);
                  setNote("");
                  toast.success("Order status updated");
                }}
              >
                Save update
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
         <Dialog open={adjustOpen} onOpenChange={setAdjustOpen}>
     <DialogContent className="admin-dialog max-w-md">
       <DialogHeader>
         <DialogTitle>Adjust Order Commission</DialogTitle>
         <DialogDescription>
           Reverse all commissions on cancellation/full refund, or adjust proportionally for a partial refund.
         </DialogDescription>
       </DialogHeader>
       <div className="space-y-3 text-xs">
         <label className="block space-y-1 font-medium">
           Adjustment Type
           <Select
             value={adjustMode}
             onValueChange={(v: "full_reverse" | "partial_refund") => setAdjustMode(v)}
           >
             <SelectTrigger>
               <SelectValue />
             </SelectTrigger>
             <SelectContent>
               <SelectItem value="full_reverse">Full Reversal (Cancel / Full Refund)</SelectItem>
               <SelectItem value="partial_refund">Partial Refund (Proportional)</SelectItem>
             </SelectContent>
           </Select>
         </label>
         {adjustMode === "partial_refund" && (
           <label className="block space-y-1 font-medium">
             Refund Amount (₹, max {order.total})
             <Input
               type="number"
               min={1}
               max={order.total}
               value={refundAmount}
               onChange={(e) => setRefundAmount(e.target.value)}
               placeholder="e.g. 500"
             />
           </label>
         )}
         <label className="block space-y-1 font-medium">
           Reason *
           <Input
             value={adjustReason}
             onChange={(e) => setAdjustReason(e.target.value)}
             placeholder="Customer cancelled / partial item return"
           />
         </label>
         <div className="flex justify-end gap-2 pt-2">
           <Button variant="outline" onClick={() => setAdjustOpen(false)}>
             Cancel
           </Button>
           <Button
             disabled={adjusting}
             onClick={async () => {
               if (!adjustReason.trim()) {
                 toast.error("Please provide a reason.");
                 return;
               }
               setAdjusting(true);
               try {
                 await callBackendApi("admin.commissions.adjustOrder", {
                   orderId: order.id,
                   mode: adjustMode,
                   refundAmount:
                     adjustMode === "partial_refund" ? Number(refundAmount) : undefined,
                   reason: adjustReason.trim(),
                 });
                 toast.success("Commission updated");
                 setAdjustOpen(false);
                 await refreshOrder();
               } catch (err: any) {
                 toast.error(err?.message || "Failed to adjust commission");
               } finally {
                 setAdjusting(false);
               }
             }}
           >
             {adjusting ? "Updating…" : "Confirm Adjustment"}
           </Button>
         </div>
       </div>
     </DialogContent>
   </Dialog>
    </>
  );
}

export function OrderStatusPage() {
  const { orders, updateOrderStatus } = useAdmin();
  const [view, setView] = useState("Board");
  const [note, setNote] = useState("");
  return (
    <>
      <PageHeader
        title="Order status"
        description="Move each order through fulfilment. Customers see these updates in their order history."
        action={<SectionTabs options={["Board", "Table"]} value={view} onChange={setView} />}
      />
      {view === "Board" ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          {statuses.map((status, index) => (
            <div
              key={status}
              className="min-h-64 rounded-xl border border-border/70 bg-card/45 p-3"
            >
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-semibold">{status}</p>
                <Badge variant="secondary">
                  {orders.filter((order) => order.status === status).length}
                </Badge>
              </div>
              <div className="space-y-2">
                {orders
                  .filter((order) => order.status === status)
                  .slice(0, 8)
                  .map((order) => {
                    const hasPending = (order.balancePaid ?? 0) > 0;
                    return (
                      <Card
                        key={order.id}
                        className={
                          hasPending
                            ? "admin-panel border-destructive/50 bg-destructive/5"
                            : "admin-panel"
                        }
                      >
                        <CardContent className="p-3">
                          <div className="flex items-center justify-between">
                            <span
                              className={
                                hasPending
                                  ? "text-xs font-semibold text-destructive"
                                  : "text-xs font-semibold"
                              }
                            >
                              {order.id}
                            </span>
                            <FamilyBadge family={order.items[0]?.family ?? "customisable"} />
                          </div>

                          <p
                            className={
                              hasPending
                                ? "mt-2 truncate text-sm text-destructive"
                                : "mt-2 truncate text-sm"
                            }
                          >
                            {order.customerName}
                          </p>

                          <p className="mt-1 text-xs text-muted-foreground">
                            {formatMoney(order.total)}
                          </p>

                          {/* Warning line for unpaid balance */}
                          {hasPending ? (
                            <p className="mt-1 text-xs font-semibold text-destructive">
                              Payment pending · {formatMoney(order.balancePaid)}
                            </p>
                          ) : null}

                          <Select
                            value={order.status}
                            onValueChange={(next) => {
                              updateOrderStatus(order.id, next as OrderStatus, note || undefined);
                              toast.success(`${order.id} moved to ${next}`);
                            }}
                          >
                            <SelectTrigger className="mt-3 h-8 text-[11px]">
                              <SelectValue placeholder="Move to…" />
                            </SelectTrigger>
                            <SelectContent>
                              {statuses.map((next) => (
                                <SelectItem value={next} key={next}>
                                  {next}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </CardContent>
                      </Card>
                    );
                  })}
              </div>
              {index < 4 && (
                <p className="mt-3 text-center text-[10px] text-muted-foreground">
                  Move orders from the menu
                </p>
              )}
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="mb-3 max-w-xs">
            <Input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Optional status note"
            />
          </div>
          <DataTable
            rows={orders}
            exportName="order-status"
            exportTitle="Order status board"
            columns={[
              {
                key: "id",
                label: "Order",
                render: (item) => (
                  <span
                    className={
                      item.balancePaid > 0 ? "font-semibold text-destructive" : "font-semibold"
                    }
                  >
                    {item.id}
                    {item.balancePaid > 0 ? " · Payment pending" : ""}
                  </span>
                ),
              },
              {
                key: "customer",
                label: "Customer",
                render: (item) => (
                  <span className={item.balancePaid > 0 ? "text-destructive" : undefined}>
                    {item.customerName}
                  </span>
                ),
                exportValue: (item) => item.customerName,
              },
              {
                key: "family",
                label: "Family",
                render: (item) => <FamilyBadge family={item.items[0]?.family ?? "customisable"} />,
                exportValue: (item) => item.items[0]?.family ?? "customisable",
                exportType: "status",
              },
              {
                key: "updatedAt",
                label: "Last update",
                exportOnly: true,
                exportType: "date",
                render: () => null,
              },
              {
                key: "status",
                label: "Status",
                exportType: "status",
                render: (item) => (
                  <Select
                    value={item.status}
                    onValueChange={(value) => {
                      updateOrderStatus(item.id, value as OrderStatus, note || undefined);
                      toast.success(`${item.id} status updated`);
                    }}
                  >
                    <SelectTrigger className="w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {statuses.map((status) => (
                        <SelectItem key={status} value={status}>
                          {status}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ),
              },
              {
                key: "payment",
                label: "Payment",
                render: (item) =>
                  item.balancePaid > 0 ? (
                    <span className="font-semibold text-destructive">
                      Pending {formatMoney(item.balancePaid)}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Fully paid</span>
                  ),
                exportValue: (item) =>
                  item.balancePaid > 0 ? `Pending ${item.balancePaid}` : "Fully paid",
              },
              {
                key: "total",
                label: "Total",
                render: (item) => (
                  <span
                    className={item.balancePaid > 0 ? "text-destructive font-semibold" : undefined}
                  >
                    {formatMoney(item.total)}
                  </span>
                ),
                exportType: "money",
                exportTotal: true,
              },
            ]}
          />
        </>
      )}
    </>
  );
}

export function CustomersPage() {
  const { customers, orders } = useAdmin();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const records = customers
    .map((customer) => {
      const own = orders.filter((order) => order.customerEmail === customer.email);
      const spend = own.reduce((sum, order) => sum + order.total, 0);
      return {
        ...customer,
        orderCount: own.length,
        spend,
        avg: own.length ? spend / own.length : 0,
        last: own.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.createdAt,
        custom: own.filter((order) => order.items.some((item) => item.family === "customisable"))
          .length,
        ready: own.filter((order) => order.items.some((item) => item.family === "readymade"))
          .length,
      };
    })
    .filter((customer) =>
      `${customer.name} ${customer.email} ${customer.city}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    );
  return (
    <>
      <PageHeader
        title="Customers"
        description="Know your players: their spend, order mix and most recent activity."
      />
      <div className="mb-4 max-w-sm space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Search
        </label>
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search name, email or city"
        />
      </div>
      <DataTable
        rows={records}
        exportName="customers"
        exportTitle="Customers"
        searchText={search}
        onRowClick={(customer) =>
          void navigate({ to: "/admin/customers/$customerId", params: { customerId: customer.id } })
        }
        columns={[
          {
            key: "name",
            label: "Customer",
            render: (item) => (
              <div>
                <p className="font-semibold">{item.name}</p>
                <p className="text-[10px] text-muted-foreground">{item.email}</p>
              </div>
            ),
          },
          { key: "email", label: "Email", exportOnly: true, render: () => null },
          { key: "phone", label: "Phone", render: (item) => item.phone },
          { key: "city", label: "City", render: (item) => item.city },
          {
            key: "joined",
            label: "Joined",
            render: (item) => formatDateTime(item.joinedAt),
            exportValue: (item) => item.joinedAt,
            exportType: "datetime",
          },
          {
            key: "orders",
            label: "Orders",
            exportValue: (item) => item.orderCount,
            exportType: "number",
            exportTotal: true,
            render: (item) => (
              <span>
                {item.orderCount}{" "}
                {item.orderCount > 1 && (
                  <Badge className="ml-1 bg-admin-lime/10 text-admin-lime">Repeat</Badge>
                )}
              </span>
            ),
          },
          {
            key: "spend",
            label: "Total spent",
            render: (item) => formatMoney(item.spend),
            exportType: "money",
            exportTotal: true,
          },
          {
            key: "avg",
            label: "Average order",
            render: (item) => formatMoney(item.avg),
            exportType: "money",
          },
          {
            key: "mix",
            label: "Custom / Ready",
            render: (item) => `${item.custom} / ${item.ready}`,
            exportValue: (item) => `${item.custom} / ${item.ready}`,
          },
          {
            key: "last",
            label: "Last order",
            render: (item) => formatDateTime(item.last),
            exportValue: (item) => item.last ?? "",
            exportType: "datetime",
          },
        ]}
      />
    </>
  );
}

export function CustomerDetailPage() {
  const { customers, orders } = useAdmin();
  const id = useLocation().pathname.split("/").at(-1);
  const customer = customers.find((item) => item.id === id);
  const own = orders.filter((order) => order.userId === id);
  if (!customer)
    return (
      <PageHeader
        title="Customer not found"
        description="This customer is not in the demo records."
      />
    );
  const spend = own.reduce((sum, order) => sum + order.total, 0);
  const byMonth = Array.from({ length: 6 }, (_, index) => ({
    month: ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"][index] ?? "",
    spend: own
      .filter((order) => new Date(order.createdAt).getMonth() === (5 + index) % 12)
      .reduce((sum, order) => sum + order.total, 0),
  }));
  return (
    <>
      <PageHeader
        title={customer.name}
        description={`${customer.email} · ${customer.phone} · ${customer.city}`}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard title="Lifetime value" value={formatMoney(spend)} icon={Wallet} accent="lime" />
        <StatCard title="Orders" value={String(own.length)} icon={ShoppingBag} accent="blue" />
        <StatCard
          title="Average order"
          value={formatMoney(own.length ? spend / own.length : 0)}
          icon={TrendingUp}
          accent="orange"
        />
      </div>
      <Card className="admin-panel mt-4">
        <CardHeader>
          <CardTitle className="text-base">Spend over time</CardTitle>
        </CardHeader>
        <CardContent className="h-[250px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={byMonth}>
              <CartesianGrid stroke="var(--admin-chart-grid)" vertical={false} />
              <XAxis dataKey="month" tick={{ fill: "var(--admin-muted)", fontSize: 11 }} />
              <YAxis tick={{ fill: "var(--admin-muted)", fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  background: "var(--admin-card)",
                  border: "1px solid var(--admin-border)",
                }}
              />
              <Area
                type="monotone"
                dataKey="spend"
                stroke="var(--admin-blue)"
                fill="var(--admin-blue)"
                fillOpacity={0.12}
              />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
      <div className="mt-4">
        <DataTable
          rows={own}
          exportName={`customer-${customer?.name ?? id}`.toLowerCase().replace(/[^a-z0-9]+/g, "-")}
          exportTitle={`Orders of ${customer?.name ?? "customer"}`}
          columns={[
            { key: "id", label: "Order", render: (item) => item.id },
            {
              key: "family",
              label: "Family",
              render: (item) => <FamilyBadge family={item.items[0]?.family ?? "customisable"} />,
              exportValue: (item) => item.items[0]?.family ?? "customisable",
              exportType: "status",
            },
            {
              key: "date",
              label: "Date",
              render: (item) => new Date(item.createdAt).toLocaleDateString("en-IN"),
              exportValue: (item) => item.createdAt,
              exportType: "date",
            },
            {
              key: "payment",
              label: "Payment",
              exportOnly: true,
              render: () => null,
              exportValue: (item) => `${item.paymentMethod} · ${item.payMode}`,
            },
            {
              key: "total",
              label: "Total",
              render: (item) => formatMoney(item.total),
              exportType: "money",
              exportTotal: true,
            },
            {
              key: "status",
              label: "Status",
              render: (item) => <StatusBadge status={item.status} />,
              exportType: "status",
            },
          ]}
        />
      </div>
    </>
  );
}

export function PaymentsPage() {
  const { payments, orders } = useAdmin();
  const now = Date.now();
  const collected = (since: number) =>
    payments
      .filter(
        (payment) =>
          payment.status === "Collected" && now - new Date(payment.date).getTime() < since,
      )
      .reduce((sum, payment) => sum + payment.amount, 0);
  const lifetime = payments
    .filter((payment) => payment.status === "Collected")
    .reduce((sum, payment) => sum + payment.amount, 0);
  const pending = payments
    .filter((payment) => payment.status === "Pending")
    .reduce((sum, payment) => sum + payment.amount, 0);
  const method = ["UPI", "Card", "Net Banking", "COD"].map((name) => ({
    name,
    value: payments
      .filter((payment) => payment.method === name && payment.status === "Collected")
      .reduce((sum, payment) => sum + payment.amount, 0),
  }));
  const trend = Array.from({ length: 7 }, (_, index) => ({
    day: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][index] ?? "",
    amount: Math.round((lifetime / 7) * (0.45 + ((index * 17) % 10) / 10)),
  }));
  return (
    <>
      <PageHeader
        title="Payments"
        description="Collected sales, payment methods and outstanding balances."
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Today"
          value={formatMoney(collected(86400000))}
          icon={CircleDollarSign}
          accent="lime"
        />
        <StatCard
          title="Last 7 days"
          value={formatMoney(collected(7 * 86400000))}
          icon={TrendingUp}
          accent="blue"
        />
        <StatCard
          title="Last 30 days"
          value={formatMoney(collected(30 * 86400000))}
          icon={CreditCard}
          accent="teal"
        />
        <StatCard
          title="Lifetime collected"
          value={formatMoney(lifetime)}
          icon={Wallet}
          accent="orange"
        />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.4fr_0.8fr]">
        <Card className="admin-panel">
          <CardHeader>
            <CardTitle className="text-base">Collected revenue</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend}>
                <CartesianGrid stroke="var(--admin-chart-grid)" vertical={false} />
                <XAxis dataKey="day" tick={{ fill: "var(--admin-muted)", fontSize: 11 }} />
                <YAxis tick={{ fill: "var(--admin-muted)", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    background: "var(--admin-card)",
                    border: "1px solid var(--admin-border)",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="amount"
                  stroke="var(--admin-teal)"
                  fill="var(--admin-teal)"
                  fillOpacity={0.16}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="admin-panel">
          <CardHeader>
            <CardTitle className="text-base">Payment methods</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[180px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={method}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={45}
                    outerRadius={70}
                    paddingAngle={3}
                  >
                    {method.map((entry, index) => (
                      <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <p className="text-center text-sm">
              Pending balance{" "}
              <span className="font-semibold text-admin-orange">{formatMoney(pending)}</span>
            </p>
          </CardContent>
        </Card>
      </div>
      <div className="mt-4">
        <DataTable
          rows={payments}
          exportName="payments"
          exportTitle="Payments"
          columns={[
            { key: "id", label: "Payment ID", exportOnly: true, render: () => null },
            { key: "orderId", label: "Order", render: (item) => item.orderId },
            { key: "customerName", label: "Customer", render: (item) => item.customerName },
            { key: "method", label: "Method", render: (item) => item.method },
            { key: "mode", label: "Mode", render: (item) => item.mode },
            {
              key: "amount",
              label: "Amount",
              render: (item) => formatMoney(item.amount),
              exportType: "money",
              exportTotal: true,
            },
            {
              key: "date",
              label: "Date",
              render: (item) => formatDateTime(item.date),
              exportType: "datetime",
            },
            {
              key: "status",
              label: "Status",
              render: (item) => <StatusBadge status={item.status} />,
              exportType: "status",
            },
          ]}
        />
      </div>
    </>
  );
}

export function AnalyticsPage() {
  const { orders, customers } = useAdmin();
  const [family, setFamily] = useState("all");
  const ordersFiltered = orders.filter(
    (order) => family === "all" || order.items.some((item) => item.family === family),
  );
  const bySection = sections.map((section) => ({
    section: section.replace("Custom ", ""),
    revenue: ordersFiltered
      .filter((order) => order.items.some((item) => item.section === section))
      .reduce((sum, order) => sum + order.total, 0),
    orders: ordersFiltered.filter((order) => order.items.some((item) => item.section === section))
      .length,
  }));
  const sizeData = ["XS", "S", "M", "L", "XL", "2XL", "3XL"].map((size) => ({
    size,
    count: ordersFiltered.reduce(
      (sum, order) =>
        sum +
        order.items
          .filter((item) => item.size === size)
          .reduce((quantity, item) => quantity + item.quantity, 0),
      0,
    ),
  }));
  const topCustomers = customers
    .map((customer) => ({
      ...customer,
      spend: orders
        .filter((order) => order.customerEmail === customer.email)
        .reduce((sum, order) => sum + order.total, 0),
    }))
    .sort((a, b) => b.spend - a.spend)
    .slice(0, 8);
  return (
    <>
      <PageHeader
        title="Analytics"
        description="Compare sales, product mix and customer behavior across the store."
        action={
          <div className="flex gap-2">
            <Input type="date" aria-label="Start date" className="w-36" />
            <Input type="date" aria-label="End date" className="w-36" />
          </div>
        }
      />
      <div className="mb-4 flex items-center gap-3">
        <span className="text-xs text-muted-foreground">Family filter</span>
        <Select value={family} onValueChange={setFamily}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All families</SelectItem>
            <SelectItem value="customisable">Customisable</SelectItem>
            <SelectItem value="readymade">Readymade</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="admin-panel">
          <CardHeader>
            <CardTitle className="text-base">Revenue vs orders</CardTitle>
          </CardHeader>
          <CardContent className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={bySection}>
                <CartesianGrid stroke="var(--admin-chart-grid)" vertical={false} />
                <XAxis dataKey="section" tick={{ fill: "var(--admin-muted)", fontSize: 10 }} />
                <YAxis yAxisId="left" tick={{ fill: "var(--admin-muted)", fontSize: 10 }} />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fill: "var(--admin-muted)", fontSize: 10 }}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--admin-card)",
                    border: "1px solid var(--admin-border)",
                  }}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="revenue"
                  stroke="var(--admin-blue)"
                  strokeWidth={2.5}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="orders"
                  stroke="var(--admin-orange)"
                  strokeWidth={2.5}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="admin-panel">
          <CardHeader>
            <CardTitle className="text-base">Sales by section</CardTitle>
          </CardHeader>
          <CardContent className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bySection} layout="vertical" margin={{ left: 20, right: 12 }}>
                <CartesianGrid stroke="var(--admin-chart-grid)" horizontal={false} />
                <XAxis type="number" tick={{ fill: "var(--admin-muted)", fontSize: 10 }} />
                <YAxis
                  type="category"
                  dataKey="section"
                  width={100}
                  tick={{ fill: "var(--admin-muted)", fontSize: 10 }}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--admin-card)",
                    border: "1px solid var(--admin-border)",
                  }}
                />
                <Bar dataKey="revenue" fill="var(--admin-orange)" radius={[0, 5, 5, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="admin-panel">
          <CardHeader>
            <CardTitle className="text-base">Size distribution</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sizeData}>
                <CartesianGrid stroke="var(--admin-chart-grid)" vertical={false} />
                <XAxis dataKey="size" tick={{ fill: "var(--admin-muted)", fontSize: 11 }} />
                <YAxis tick={{ fill: "var(--admin-muted)", fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="count" fill="var(--admin-teal)" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="admin-panel">
          <CardHeader>
            <CardTitle className="text-base">Top customers by spend</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <DataTable
              rows={topCustomers}
              exportName="analytics-top-customers"
              exportTitle="Analytics · Top customers by spend"
              columns={[
                { key: "name", label: "Customer", render: (item) => item.name },
                { key: "city", label: "City", render: (item) => item.city },
                {
                  key: "spend",
                  label: "Spend",
                  render: (item) => formatMoney(item.spend),
                  exportType: "money",
                  exportTotal: true,
                },
              ]}
            />
          </CardContent>
        </Card>
      </div>
      <div className="mt-4">
        <DataTable
          rows={bySection}
          exportName="analytics-sections"
          exportTitle="Analytics · Revenue by section"
          columns={[
            { key: "section", label: "Section", render: (item) => item.section },
            {
              key: "orders",
              label: "Orders",
              render: (item) => item.orders,
              exportType: "number",
              exportTotal: true,
            },
            {
              key: "revenue",
              label: "Revenue",
              render: (item) => formatMoney(item.revenue),
              exportType: "money",
              exportTotal: true,
            },
          ]}
        />
      </div>
    </>
  );
}

export function CouponsPage() {
  const { coupons, setCoupons } = useAdmin();
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [open, setOpen] = useState(false);
  const create = () => {
    setEditing({
      code: "",
      label: "",
      amount: 100,
      discountType: "flat",
      minimumSubtotal: 0,
      active: true,
      startsAt: new Date().toISOString().slice(0, 10),
      expiresAt: "2027-12-31",
      usageLimit: null,
      usageCount: 0,
    });
    setOpen(true);
  };
  const save = () => {
    if (
      !editing ||
      !editing.code.trim() ||
      !editing.label.trim() ||
      coupons.some(
        (coupon) =>
          coupon.code === editing.code.toUpperCase() &&
          coupon.code !== (coupons.find((item) => item.label === editing.label)?.code ?? ""),
      )
    ) {
      toast.error("Enter a unique coupon code and label");
      return;
    }
    const entry = { ...editing, code: editing.code.toUpperCase() };
    const exists = coupons.some((item) => item.code === entry.code);
    setCoupons(
      exists
        ? coupons.map((item) => (item.code === entry.code ? entry : item))
        : [...coupons, entry],
    );
    setOpen(false);
    toast.success("Coupon saved");
  };
  return (
    <>
      <PageHeader
        title="Coupons"
        description="Create storewide offers with clear minimums, dates and usage limits."
        action={
          <Button onClick={create}>
            <Plus className="size-4" />
            Add coupon
          </Button>
        }
      />
      <DataTable
        rows={coupons}
        exportName="coupons"
        exportTitle="Coupons"
        columns={[
          {
            key: "code",
            label: "Code",
            render: (item) => <span className="font-mono font-semibold">{item.code}</span>,
          },
          { key: "label", label: "Offer", render: (item) => item.label },
          { key: "discountType", label: "Type", exportOnly: true, render: () => null },
          {
            key: "amount",
            label: "Discount",
            render: (item) => formatMoney(item.amount),
            exportValue: (item) =>
              item.discountType === "percentage" ? `${item.amount}%` : `₹${item.amount}`,
          },
          {
            key: "min",
            label: "Minimum",
            render: (item) => formatMoney(item.minimumSubtotal),
            exportValue: (item) => item.minimumSubtotal,
            exportType: "money",
          },
          {
            key: "usage",
            label: "Uses",
            render: (item) => `${item.usageCount} / ${item.usageLimit ?? "∞"}`,
            exportValue: (item) => `${item.usageCount} / ${item.usageLimit ?? "∞"}`,
          },
          {
            key: "startsAt",
            label: "Starts",
            exportOnly: true,
            exportType: "date",
            render: () => null,
          },
          {
            key: "expiry",
            label: "Expires",
            render: (item) => item.expiresAt ?? "No expiry",
            exportValue: (item) => item.expiresAt ?? "No expiry",
            exportType: "date",
          },
          {
            key: "active",
            label: "Status",
            exportType: "status",
            exportValue: (item) => (item.active ? "Active" : "Paused"),
            render: (item) => (
              <Switch
                checked={item.active}
                onCheckedChange={(checked) => {
                  setCoupons(
                    coupons.map((coupon) =>
                      coupon.code === item.code ? { ...coupon, active: checked } : coupon,
                    ),
                  );
                  toast.success(checked ? "Coupon activated" : "Coupon paused");
                }}
              />
            ),
          },
          {
            key: "actions",
            label: "Actions",
            render: (item) => (
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setEditing(item);
                    setOpen(true);
                  }}
                  aria-label={`Edit ${item.code}`}
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setCoupons(coupons.filter((coupon) => coupon.code !== item.code));
                    toast.success("Coupon deleted");
                  }}
                  aria-label={`Delete ${item.code}`}
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
            ),
          },
        ]}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="admin-dialog">
          <DialogHeader>
            <DialogTitle>
              {editing && coupons.some((item) => item.code === editing.code)
                ? "Edit coupon"
                : "New coupon"}
            </DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-3">
              <Field label="Code">
                <Input
                  value={editing.code}
                  onChange={(event) =>
                    setEditing({ ...editing, code: event.target.value.toUpperCase() })
                  }
                />
              </Field>
              <Field label="Offer label">
                <Input
                  value={editing.label}
                  onChange={(event) => setEditing({ ...editing, label: event.target.value })}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Flat amount (₹)">
                  <Input
                    type="number"
                    value={editing.amount}
                    onChange={(event) =>
                      setEditing({ ...editing, amount: Number(event.target.value) })
                    }
                  />
                </Field>
                <Field label="Minimum subtotal (₹)">
                  <Input
                    type="number"
                    value={editing.minimumSubtotal}
                    onChange={(event) =>
                      setEditing({ ...editing, minimumSubtotal: Number(event.target.value) })
                    }
                  />
                </Field>
                <Field label="Starts">
                  <Input
                    type="date"
                    value={editing.startsAt}
                    onChange={(event) => setEditing({ ...editing, startsAt: event.target.value })}
                  />
                </Field>
                <Field label="Expires">
                  <Input
                    type="date"
                    value={editing.expiresAt ?? ""}
                    onChange={(event) =>
                      setEditing({ ...editing, expiresAt: event.target.value || null })
                    }
                  />
                </Field>
              </div>
              <Button onClick={save} className="w-full">
                Save coupon
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ShowcasePage() {
  const { showcase, setShowcase } = useAdmin();
  const [dialog, setDialog] = useState(false);
  return (
    <>
      <PageHeader
        title="Our customers"
        description="Choose the customer stories that appear in the Jersifit showcase."
        action={
          <Button onClick={() => setDialog(true)}>
            <Plus className="size-4" />
            Add customer story
          </Button>
        }
      />
      {showcase.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {showcase.map((entry) => (
            <Card key={entry.id} className="admin-panel overflow-hidden">
              <div className="aspect-[16/10] bg-muted">
                {entry.image && (
                  <img src={entry.image} alt={entry.name} className="size-full object-cover" />
                )}
              </div>
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-semibold">{entry.name}</p>
                    <p className="text-xs text-muted-foreground">{entry.location}</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Delete customer story"
                    onClick={() => {
                      setShowcase(showcase.filter((item) => item.id !== entry.id));
                      toast.success("Story removed");
                    }}
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">{entry.description}</p>
                <p className="mt-3 text-[10px] text-admin-blue">
                  {entry.productId ? "Linked product" : (entry.category ?? "No product link")}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="admin-panel">
          <EmptyState
            title="No customer stories yet"
            detail="Add a customer photo and a short story to bring your community to life."
            action={
              <Button onClick={() => setDialog(true)}>
                <Plus className="mr-2 size-4" />
                Add a story
              </Button>
            }
          />
        </Card>
      )}
      {dialog && (
        <ShowcaseEditor
          onClose={() => setDialog(false)}
          onSave={(entry) => {
            setShowcase([entry, ...showcase]);
            setDialog(false);
            toast.success("Customer story added");
          }}
        />
      )}
    </>
  );
}

export function StoreSettingsPage() {
  const {
    settings,
    setSettings,
    resetDemo,
    products,
    categories,
    customers,
    orders,
    payments,
    coupons,
    showcase,
  } = useAdmin();
  const usage =
    typeof window === "undefined"
      ? 0
      : new Blob(Object.keys(localStorage).map((key) => `${key}${localStorage.getItem(key) ?? ""}`))
          .size;
  const [confirmReset, setConfirmReset] = useState(false);
  const backup = () => {
    const file = { products, categories, customers, orders, payments, coupons, settings, showcase };
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "jersifit-demo-backup.json";
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Backup downloaded");
  };
  const importBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data: unknown = JSON.parse(await file.text());
      window.dispatchEvent(new CustomEvent("jf:import-backup", { detail: data }));
      toast.success("Backup loaded");
    } catch {
      toast.error("This file is not a valid backup");
    }
  };
  return (
    <>
      <PageHeader
        title="Store settings"
        description="Store details, tax rules and demo-data controls."
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="admin-panel">
          <CardHeader>
            <CardTitle className="text-base">Store details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="Store name">
              <Input
                value={settings.storeName}
                onChange={(event) => setSettings({ ...settings, storeName: event.target.value })}
              />
            </Field>
            <Field label="Support email">
              <Input
                type="email"
                value={settings.supportEmail}
                onChange={(event) => setSettings({ ...settings, supportEmail: event.target.value })}
              />
            </Field>
            <Field label="Support phone">
              <Input
                value={settings.supportPhone}
                onChange={(event) => setSettings({ ...settings, supportPhone: event.target.value })}
              />
            </Field>
            <Field label="GST rate (%)">
              <Input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={settings.gstRate}
                onChange={(event) =>
                  setSettings({ ...settings, gstRate: Number(event.target.value) })
                }
              />
            </Field>
            <Button onClick={() => toast.success("Store settings saved")}>Save settings</Button>
          </CardContent>
        </Card>
        <Card className="admin-panel">
          <CardHeader>
            <CardTitle className="text-base">Demo data tools</CardTitle>
            <p className="text-xs text-muted-foreground">
              Keep a local backup before resetting this browser’s demo.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button variant="outline" className="w-full justify-start" onClick={backup}>
              <Download className="size-4" />
              Export JSON backup
            </Button>
            <label className="flex cursor-pointer items-center gap-3 rounded-md border border-input px-4 py-2 text-sm hover:bg-accent">
              <FileText className="size-4" />
              Import JSON backup
              <input
                type="file"
                accept="application/json"
                className="sr-only"
                onChange={(event) => {
                  void importBackup(event.target.files?.[0]);
                }}
              />
            </label>
            <Button
              variant="destructive"
              className="w-full justify-start"
              onClick={() => setConfirmReset(true)}
            >
              <Trash2 className="size-4" />
              Reset demo data
            </Button>
            <div className="mt-5 rounded-lg border border-border/70 p-4">
              <div className="flex justify-between text-xs">
                <span>Browser storage used</span>
                <strong>{(usage / 1024).toFixed(0)} KB / 5 MB</strong>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-admin-blue"
                  style={{ width: `${Math.min(100, (usage / (5 * 1024 * 1024)) * 100)}%` }}
                />
              </div>
              <p className="mt-2 text-[10px] text-muted-foreground">
                Uploaded images are compressed before saving.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
      <Dialog open={confirmReset} onOpenChange={setConfirmReset}>
        <DialogContent className="admin-dialog max-w-sm">
          <DialogHeader>
            <DialogTitle>Reset demo data?</DialogTitle>
            <DialogDescription>
              This clears saved changes and recreates the Jersifit sample records.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                resetDemo();
                setConfirmReset(false);
                toast.success("Demo data restored");
              }}
            >
              Reset demo
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5 text-xs font-medium">
      {label}
      {required && <span className="text-destructive"> *</span>}
      {children}
    </label>
  );
}
function FilterSelect({
  value,
  onChange,
  options,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  label?: string;
}) {
  return (
    <div className="space-y-1">
      {label && (
        <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </label>
      )}
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full sm:w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option === "all" ? "All" : option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
