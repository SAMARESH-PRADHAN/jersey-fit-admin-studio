import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  ArrowLeft,
  Check,
  Copy,
  CreditCard,
  Eye,
  KeyRound,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  UserCheck,
  Users,
  UserX,
  Wallet,
} from "lucide-react";
import { callBackendApi, resolveMediaUrl } from "@/lib/api-client";
import {
  DataTable,
  EmptyState,
  formatDateTime,
  formatMoney,
  ImageUpload,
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
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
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

function getAgentLoginUrl() {
  if (typeof window === "undefined") return "/agent/login";
  return `${window.location.origin}/agent/login`;
}

function getAgentReferralUrl(token: string) {
  return `${STOREFRONT_BASE}/?ref=${token}`;
}

function copyText(text: string, label: string) {
  void navigator.clipboard.writeText(text);
  toast.success(`${label} copied`);
}

function shareAgentCredentialsWhatsApp(agent: {
  fullName: string;
  agentCode: string;
  phone: string;
  loginCode?: string | null;
  referralToken: string;
}) {
  const loginUrl = getAgentLoginUrl();
  const refUrl = getAgentReferralUrl(agent.referralToken);
  const lines = [
    `Hello ${agent.fullName},`,
    `Welcome to Jersifit Sales Partner Program!`,
    ``,
    `Agent ID: ${agent.agentCode}`,
    ...(agent.loginCode ? [`Login Code: ${agent.loginCode}`] : []),
    ``,
    `Agent Login URL:`,
    loginUrl,
    ``,
    `Your Customer Referral Link:`,
    refUrl,
  ];
  const digits = agent.phone.replace(/\D/g, "");
  const waPhone = digits.length === 10 ? `91${digits}` : digits;
  const url = `https://wa.me/${waPhone}?text=${encodeURIComponent(lines.join("\n"))}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

function CommissionStatusBadge({ status }: { status: string }) {
  const cls =
    status === "paid"
      ? "bg-admin-lime/15 text-admin-lime border-admin-lime/30"
      : status === "payable"
        ? "bg-admin-blue/15 text-admin-blue border-admin-blue/30"
        : status === "reversed"
          ? "bg-destructive/15 text-destructive border-destructive/30"
          : "bg-admin-orange/15 text-admin-orange border-admin-orange/30";
  return (
    <Badge variant="outline" className={`capitalize ${cls}`}>
      {status}
    </Badge>
  );
}

function QrZoomDialog({
  preview,
  onClose,
}: {
  preview: { url: string; title: string } | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={Boolean(preview)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="admin-dialog max-w-md">
        <DialogHeader>
          <DialogTitle>{preview?.title || "Agent UPI QR Scanner"}</DialogTitle>
          <DialogDescription>Scan with any UPI app for manual payout.</DialogDescription>
        </DialogHeader>
        {preview && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-white p-4">
            <img
              src={preview.url}
              alt={preview.title}
              className="max-h-80 w-full object-contain"
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface AgentFormState {
  fullName: string;
  phone: string;
  email: string;
  address: string;
  joiningDate: string;
  status: "active" | "inactive";
  panNumber: string;
 aadhaarNumber: string;
  accountHolderName: string;
  bankAccountNumber: string;
  ifscCode: string;
  bankName: string;
  branchName: string;
  upiQrUrl: string;
}

const emptyAgentForm = (): AgentFormState => ({
  fullName: "",
  phone: "",
  email: "",
  address: "",
  joiningDate: new Date().toISOString().slice(0, 10),
  status: "active",
  panNumber: "",
  aadhaarNumber: "",
  accountHolderName: "",
  bankAccountNumber: "",
  ifscCode: "",
  bankName: "",
  branchName: "",
  upiQrUrl: "",
});

// ============================================================
// 1. SALES AGENTS LISTING PAGE
// ============================================================

export function SalesAgentsPage() {
  const [agents, setAgents] = useState<SalesAgent[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 10;

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [joinedFrom, setJoinedFrom] = useState("");
  const [joinedTo, setJoinedTo] = useState("");
  const [sortBy, setSortBy] = useState<"createdAt" | "joiningDate" | "fullName">("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [loading, setLoading] = useState(false);

  const [summary, setSummary] = useState({
    totalAgents: 0,
    activeAgents: 0,
    inactiveAgents: 0,
    totalAgentSales: 0,
    totalAgentCommission: 0,
    pendingCommission: 0,
  });

  // Create / Edit dialog
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AgentFormState>(emptyAgentForm);
  const [saving, setSaving] = useState(false);

  // Created credentials modal (shown once after creation)
  const [createdResult, setCreatedResult] = useState<{
    agent: SalesAgent;
    loginCode: string;
  } | null>(null);
const [qrPreview, setQrPreview] = useState<{ url: string; title: string } | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(0);
  }, [debouncedSearch, statusFilter, joinedFrom, joinedTo, sortBy, sortDir]);

  const loadAgents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await callBackendApi<{
        agents: SalesAgent[];
        total: number;
        summary: typeof summary;
      }>("admin.agents.list", {
        search: debouncedSearch || undefined,
        status: statusFilter,
        joinedFrom: joinedFrom || undefined,
        joinedTo: joinedTo || undefined,
        sortBy,
        sortDir,
        page: page + 1,
        limit: PAGE_SIZE,
      });
      setAgents(res?.agents ?? []);
      setTotal(res?.total ?? 0);
      if (res?.summary) setSummary(res.summary);
    } catch (err: any) {
      toast.error(err?.message || "Could not load sales agents");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, joinedFrom, joinedTo, sortBy, sortDir, page]);

  useEffect(() => {
    void loadAgents();
  }, [loadAgents]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyAgentForm());
    setFormOpen(true);
  };

  const openEdit = async (agent: SalesAgent) => {
    try {
      const full = await callBackendApi<SalesAgent>("admin.agents.get", { id: agent.id });
      setEditingId(full.id);
      setForm({
        fullName: full.fullName,
        phone: full.phone,
        email: full.email,
        address: full.address ?? "",
        joiningDate: new Date(full.joiningDate).toISOString().slice(0, 10),
        status: full.status,
              panNumber: full.panNumber ?? "",
      aadhaarNumber: full.aadhaarNumber ?? "",
        accountHolderName: full.accountHolderName ?? "",
        bankAccountNumber: full.bankAccountNumber ?? "",
        ifscCode: full.ifscCode ?? "",
        bankName: full.bankName ?? "",
        branchName: full.branchName ?? "",
        upiQrUrl: full.upiQrUrl ?? "",
      });
      setFormOpen(true);
    } catch (err: any) {
      toast.error(err?.message || "Could not load agent details");
    }
  };

  const handleSave = async () => {
    if (!form.fullName.trim() || !form.phone.trim() || !form.email.trim()) {
      toast.error("Full name, phone number, and email are required.");
      return;
    }
     const cleanAadhaar = form.aadhaarNumber.replace(/\D/g, "");
  if (cleanAadhaar && cleanAadhaar.length !== 12) {
    toast.error("Enter a valid 12-digit Aadhaar number (or leave empty).");
    return;
  }

  setSaving(true);
  try {
    const payload: Record<string, unknown> = {
      fullName: form.fullName.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim() || undefined,
      joiningDate: form.joiningDate ? new Date(form.joiningDate).toISOString() : undefined,
      status: form.status,
      aadhaarNumber: cleanAadhaar || "",
      accountHolderName: form.accountHolderName.trim() || undefined,
      bankAccountNumber: form.bankAccountNumber.trim() || undefined,
      ifscCode: form.ifscCode.trim().toUpperCase() || undefined,
      bankName: form.bankName.trim() || undefined,
      branchName: form.branchName.trim() || undefined,
      upiQrUrl: form.upiQrUrl.trim() || "",
    };
    if (form.panNumber.trim()) {
      payload["panNumber"] = form.panNumber.trim().toUpperCase();
    }
      if (editingId) {
        await callBackendApi("admin.agents.update", { id: editingId, data: payload });
        toast.success("Agent updated");
        setFormOpen(false);
      } else {
        const res = await callBackendApi<{ agent: SalesAgent; loginCode: string }>(
          "admin.agents.create",
          payload,
        );
        toast.success("Sales agent created");
        setFormOpen(false);
        setCreatedResult({ agent: res.agent, loginCode: res.loginCode });
      }
      await loadAgents();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save agent");
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (agent: SalesAgent) => {
    const next = agent.status === "active" ? "inactive" : "active";
    try {
      await callBackendApi("admin.agents.setStatus", { id: agent.id, status: next });
      toast.success(`Agent ${next === "active" ? "activated" : "deactivated"}`);
      await loadAgents();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update status");
    }
  };

  return (
    <>
      <PageHeader
        title="Sales Agents"
        description="Manage independent sales agents, referral tokens, commission tracking, and payouts."
        action={
          <Button onClick={openCreate}>
            <Plus className="size-4" />
            Create Agent
          </Button>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard title="Total Agents" value={String(summary.totalAgents)} icon={Users} accent="blue" />
        <StatCard title="Active Agents" value={String(summary.activeAgents)} icon={UserCheck} accent="lime" />
        <StatCard title="Inactive Agents" value={String(summary.inactiveAgents)} icon={UserX} accent="orange" />
        <StatCard
          title="Total Agent Sales"
          value={formatMoney(summary.totalAgentSales)}
          icon={TrendingUp}
          accent="teal"
        />
        <StatCard
          title="Total Agent Commission"
          value={formatMoney(summary.totalAgentCommission)}
          icon={Wallet}
          accent="blue"
        />
        <StatCard
          title="Pending & Payable Commission"
          value={formatMoney(summary.pendingCommission)}
          icon={CreditCard}
          accent="orange"
        />
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Search
          </label>
          <Input
            className="w-full sm:w-64"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, code, email, or phone"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Status
          </label>
          <Select value={statusFilter} onValueChange={(v: any) => setStatusFilter(v)}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Joined From
          </label>
          <Input
            type="date"
            className="w-40"
            value={joinedFrom}
            onChange={(e) => setJoinedFrom(e.target.value)}
          />
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Joined To
          </label>
          <Input
            type="date"
            className="w-40"
            value={joinedTo}
            onChange={(e) => setJoinedTo(e.target.value)}
          />
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Sort
          </label>
          <Select
            value={`${sortBy}:${sortDir}`}
            onValueChange={(v) => {
              const [col, dir] = v.split(":") as [typeof sortBy, typeof sortDir];
              setSortBy(col);
              setSortDir(dir);
            }}
          >
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="createdAt:desc">Newest first</SelectItem>
              <SelectItem value="createdAt:asc">Oldest first</SelectItem>
              <SelectItem value="joiningDate:desc">Joining date (latest)</SelectItem>
              <SelectItem value="fullName:asc">Name (A–Z)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {loading && <p className="mb-2 text-xs text-muted-foreground">Loading sales agents…</p>}

      <DataTable
        rows={agents}
        serverTotal={total}
        serverPage={page}
        onServerPageChange={setPage}
        pageSize={PAGE_SIZE}
        exportName="sales-agents"
        exportTitle="Jersifit Sales Agents"
        emptyTitle="No sales agents found"
        emptyDetail="Create your first sales agent to enable referral links and commissions."
        columns={[
          {
            key: "agentCode",
            label: "Agent ID / Code",
            render: (a) => (
              <div>
                <p className="font-semibold">{a.agentCode}</p>
                <p className="text-[10px] text-muted-foreground">{a.id.slice(0, 8)}</p>
              </div>
            ),
          },
          {
            key: "fullName",
            label: "Agent Name",
            render: (a) => (
              <div>
                <p className="font-medium">{a.fullName}</p>
                <p className="text-[10px] text-muted-foreground">{a.email}</p>
              </div>
            ),
          },
          {
            key: "phone",
            label: "Phone",
            render: (a) => <span className="text-xs">{a.phone}</span>,
          },
                {
        key: "loginCode",
        label: "Login Code",
        render: (a) =>
          a.loginCode ? (
            <div className="flex items-center gap-1.5">
              <code className="rounded bg-muted px-2 py-0.5 font-mono text-xs font-semibold">
                {a.loginCode}
              </code>
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                title="Copy Login Code"
                onClick={() => copyText(a.loginCode!, "Login code")}
              >
                <Copy className="size-3.5" />
              </Button>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">Reset to view</span>
          ),
      },
          {
            key: "joiningDate",
            label: "Joining Date",
            exportValue: (a) => a.joiningDate,
            render: (a) => (
              <span className="text-xs">
                {new Date(a.joiningDate).toLocaleDateString("en-IN")}
              </span>
            ),
          },
          {
            key: "totalOrders",
            label: "Total Orders",
            exportType: "number",
            render: (a) => <span>{a.totalOrders ?? 0}</span>,
          },
          {
            key: "totalSales",
            label: "Total Sales",
            exportType: "money",
            render: (a) => <span>{formatMoney(a.totalSales ?? 0)}</span>,
          },
          {
            key: "totalCommission",
            label: "Total Commission",
            exportType: "money",
            render: (a) => (
              <span className="font-semibold text-admin-lime">
                {formatMoney(a.totalCommission ?? 0)}
              </span>
            ),
          },
          {
            key: "status",
            label: "Status",
            render: (a) => (
              <div className="flex items-center gap-2">
                <Switch
                  checked={a.status === "active"}
                  onCheckedChange={() => void toggleStatus(a)}
                  aria-label={`Toggle ${a.fullName} status`}
                />
                <Badge
                  variant="outline"
                  className={
                    a.status === "active"
                      ? "border-admin-lime/40 bg-admin-lime/15 text-admin-lime"
                      : "border-border text-muted-foreground"
                  }
                >
                  {a.status}
                </Badge>
              </div>
            ),
          },
          {
            key: "actions",
            label: "Actions",
            exportable: false,
            render: (a) => (
              <div className="flex items-center gap-1">
                <Link to="/admin/sales-agents/$agentId" params={{ agentId: a.id }}>
                  <Button variant="ghost" size="icon" className="size-8" title="View Details">
                    <Eye className="size-4" />
                  </Button>
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  title="Edit Agent"
                  onClick={() => void openEdit(a)}
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  title="Copy Referral Link"
                  onClick={() => copyText(getAgentReferralUrl(a.referralToken), "Referral link")}
                >
                  <Copy className="size-4" />
                </Button>
              </div>
            ),
          },
                {
        key: "upiQrUrl",
        label: "Scanner",
        exportable: false,
        render: (a) =>
          a.upiQrUrl ? (
            <button
              type="button"
              onClick={() =>
                setQrPreview({
                  url: resolveMediaUrl(a.upiQrUrl),
                  title: `${a.fullName} (${a.agentCode}) — UPI QR`,
                })
              }
              className="group relative flex size-10 items-center justify-center overflow-hidden rounded-lg border border-border bg-white p-0.5 transition hover:scale-105 hover:border-admin-blue"
              title="Click to zoom UPI QR"
            >
              <img
                src={resolveMediaUrl(a.upiQrUrl)}
                alt="QR"
                className="size-full object-contain"
              />
            </button>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          ),
      },
                {
            key: "whatsapp",
            label: "WhatsApp",
            exportable: false,
            render: (a) => (
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 border-admin-lime/40 text-admin-lime hover:bg-admin-lime/15"
                title="Send Login Code & URL via WhatsApp"
                onClick={() =>
                  shareAgentCredentialsWhatsApp({
                    fullName: a.fullName,
                    agentCode: a.agentCode,
                    phone: a.phone,
                    loginCode: a.loginCode ?? null,
                    referralToken: a.referralToken,
                  })
                }
              >
                <MessageCircle className="size-3.5" />
                Send
              </Button>
            ),
          },
        ]}
      />

      {/* Create / Edit Agent Modal */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="admin-dialog max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Sales Agent" : "Create Sales Agent"}</DialogTitle>
            <DialogDescription>
              {editingId
                ? "Update personal, bank, or payment details. Leave PAN blank to keep existing encrypted PAN."
                : "Generates a unique Agent ID, Login Code, and separate Customer Referral Token."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 pt-2">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-admin-blue">
                Personal Details
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs font-medium">
                  Full Name *
                  <Input
                    value={form.fullName}
                    onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                    placeholder="Rahul Sharma"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium">
                  Phone Number *
                  <Input
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="+91 9876543210"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium">
                  Email Address *
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="rahul@example.com"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium">
                  Joining Date
                  <Input
                    type="date"
                    value={form.joiningDate}
                    onChange={(e) => setForm((f) => ({ ...f, joiningDate: e.target.value }))}
                  />
                </label>
                <label className="space-y-1 text-xs font-medium sm:col-span-2">
                  Complete Address
                  <Textarea
                    rows={2}
                    value={form.address}
                    onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                    placeholder="Street, City, State, PIN"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium">
                  Agent Status
                  <Select
                    value={form.status}
                    onValueChange={(v: "active" | "inactive") =>
                      setForm((f) => ({ ...f, status: v }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </label>
              </div>
            </div>

            <div>
                          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-admin-blue">
              Identity Information (Encrypted in DB · Full View for Admin)
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs font-medium">
                PAN Number
                <Input
                  value={form.panNumber}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, panNumber: e.target.value.toUpperCase() }))
                  }
                  placeholder="ABCDE1234F"
                  maxLength={10}
                />
              </label>
              <label className="space-y-1 text-xs font-medium">
                Aadhaar Number (12 Digits)
                <Input
                  value={form.aadhaarNumber}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      aadhaarNumber: e.target.value.replace(/\D/g, "").slice(0, 12),
                    }))
                  }
                  placeholder="123456789012"
                  maxLength={12}
                />
              </label>
            </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-admin-blue">
                Bank Details (Restricted Admin View)
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs font-medium">
                  Account Holder Name
                  <Input
                    value={form.accountHolderName}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, accountHolderName: e.target.value }))
                    }
                  />
                </label>
                <label className="space-y-1 text-xs font-medium">
                  Bank Account Number
                  <Input
                    value={form.bankAccountNumber}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, bankAccountNumber: e.target.value }))
                    }
                  />
                </label>
                <label className="space-y-1 text-xs font-medium">
                  IFSC Code
                  <Input
                    value={form.ifscCode}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, ifscCode: e.target.value.toUpperCase() }))
                    }
                  />
                </label>
                <label className="space-y-1 text-xs font-medium">
                  Bank Name
                  <Input
                    value={form.bankName}
                    onChange={(e) => setForm((f) => ({ ...f, bankName: e.target.value }))}
                  />
                </label>
                <label className="space-y-1 text-xs font-medium sm:col-span-2">
                  Branch Name (Optional)
                  <Input
                    value={form.branchName}
                    onChange={(e) => setForm((f) => ({ ...f, branchName: e.target.value }))}
                  />
                </label>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-admin-blue">
                UPI QR Code Image
              </p>
              <ImageUpload
                uploadType="agent_qr"
                value={form.upiQrUrl ? [resolveMediaUrl(form.upiQrUrl)] : []}
                onChange={(imgs) => setForm((f) => ({ ...f, upiQrUrl: imgs[0] ?? "" }))}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button disabled={saving} onClick={() => void handleSave()}>
                {saving ? "Saving…" : editingId ? "Save Changes" : "Create Agent"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

         {/* Created Credentials Modal */}
    <Dialog open={Boolean(createdResult)} onOpenChange={() => setCreatedResult(null)}>
      <DialogContent className="admin-dialog max-h-[90vh] w-[95vw] max-w-lg overflow-y-auto overflow-x-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <UserCheck className="size-5 text-admin-lime" />
            Agent Created Successfully
          </DialogTitle>
          <DialogDescription>
            Share these login details and the separate customer referral link with the agent.
          </DialogDescription>
        </DialogHeader>
        {createdResult && (
          <div className="space-y-3 pt-1 text-xs">
            <div className="rounded-xl border border-border bg-muted/40 p-3">
              <p className="text-[11px] text-muted-foreground">Agent ID & Name</p>
              <p className="mt-1 text-sm font-bold">
                {createdResult.agent.agentCode} · {createdResult.agent.fullName}
              </p>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 p-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-muted-foreground">Agent Login URL</p>
                <p className="mt-0.5 break-all font-mono text-xs font-medium">
                  {getAgentLoginUrl()}
                </p>
              </div>
              <Button
                size="icon"
                variant="outline"
                className="size-8 shrink-0"
                onClick={() => copyText(getAgentLoginUrl(), "Login URL")}
              >
                <Copy className="size-3.5" />
              </Button>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-admin-lime/40 bg-admin-lime/10 p-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-muted-foreground">Agent Login Code</p>
                <p className="mt-0.5 font-mono text-base font-bold tracking-wider text-admin-lime">
                  {createdResult.loginCode}
                </p>
              </div>
              <Button
                size="icon"
                variant="outline"
                className="size-8 shrink-0"
                onClick={() => copyText(createdResult.loginCode, "Login code")}
              >
                <Copy className="size-3.5" />
              </Button>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 p-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-muted-foreground">Customer Referral Link</p>
                <p className="mt-0.5 break-all font-mono text-xs font-medium">
                  {getAgentReferralUrl(createdResult.agent.referralToken)}
                </p>
              </div>
              <Button
                size="icon"
                variant="outline"
                className="size-8 shrink-0"
                onClick={() =>
                  copyText(
                    getAgentReferralUrl(createdResult.agent.referralToken),
                    "Referral link",
                  )
                }
              >
                <Copy className="size-3.5" />
              </Button>
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
              <Button
                variant="outline"
                onClick={() =>
                  shareAgentCredentialsWhatsApp({
                    fullName: createdResult.agent.fullName,
                    agentCode: createdResult.agent.agentCode,
                    phone: createdResult.agent.phone,
                    loginCode: createdResult.loginCode,
                    referralToken: createdResult.agent.referralToken,
                  })
                }
              >
                <MessageCircle className="size-4" />
                Share via WhatsApp
              </Button>
              <Button onClick={() => setCreatedResult(null)}>Done</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>

    <QrZoomDialog preview={qrPreview} onClose={() => setQrPreview(null)} />
    </>
  );
}

// ============================================================
// 2. AGENT DETAILS PAGE (6 TABS)
// ============================================================

export function AgentDetailPage() {
  const { agentId } = useParams({ from: "/admin/sales-agents_/$agentId" });
  const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    agentId,
  );
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<{
    agent: SalesAgent;
    stats: {
      totalOrders: number;
      totalSales: number;
      totalProductsSold: number;
      totalCommissionEarned: number;
      pendingCommission: number;
      payableCommission: number;
      paidCommission: number;
    };
    products: AgentProductPriceRow[];
    orders: Order[];
    commissions: AgentCommissionRow[];
    payouts: AgentPayoutRow[];
  } | null>(null);
  const [newCode, setNewCode] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isValidUuid) return;
    setLoading(true);
    try {
      const res = await callBackendApi("admin.agents.detail", { id: agentId });
      setDetail(res);
    } catch (err: any) {
      toast.error(err?.message || "Could not load agent details");
    } finally {
      setLoading(false);
    }
  }, [agentId, isValidUuid]);

  useEffect(() => {
    void load();
  }, [load]);

  const regenerateCode = async () => {
    try {
      const res = await callBackendApi<{ loginCode: string }>("admin.agents.regenerateCode", {
        id: agentId,
      });
      setNewCode(res.loginCode);
      toast.success("New login code generated");
    } catch (err: any) {
      toast.error(err?.message || "Failed to regenerate code");
    }
  };

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading agent details…</p>;
  }
  if (!detail) {
    return (
      <EmptyState
        title="Agent not found"
        detail="The requested sales agent record could not be loaded."
      />
    );
  }

  const { agent, stats, products, orders, commissions, payouts } = detail;
  const referralUrl = getAgentReferralUrl(agent.referralToken);

  return (
    <>
      <Link
        to="/admin/sales-agents"
        className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to Sales Agents
      </Link>

      <PageHeader
        title={`${agent.fullName} (${agent.agentCode})`}
        description={`Joined ${new Date(agent.joiningDate).toLocaleDateString("en-IN")} · ${agent.email} · ${agent.phone}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => copyText(referralUrl, "Referral link")}>
              <Copy className="size-4" />
              Copy Referral Link
            </Button>
            <Button variant="outline" onClick={() => void regenerateCode()}>
              <KeyRound className="size-4" />
              Reset Login Code
            </Button>
          </div>
        }
      />

      {newCode && (
        <Card className="mb-5 border-admin-lime/40 bg-admin-lime/10">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="text-xs text-muted-foreground">New Agent Login Code (shown once)</p>
              <p className="font-mono text-lg font-bold text-admin-lime">{newCode}</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => copyText(newCode, "Login code")}>
              <Copy className="size-3.5" /> Copy
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Orders" value={String(stats.totalOrders)} icon={ShoppingBag} accent="blue" />
        <StatCard title="Total Sales" value={formatMoney(stats.totalSales)} icon={TrendingUp} accent="teal" />
        <StatCard title="Products Sold" value={String(stats.totalProductsSold)} icon={Users} accent="orange" />
        <StatCard
          title="Commission Earned"
          value={formatMoney(stats.totalCommissionEarned)}
          icon={Wallet}
          accent="lime"
        />
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="products">Products & Pricing ({products.length})</TabsTrigger>
          <TabsTrigger value="orders">Orders ({orders.length})</TabsTrigger>
          <TabsTrigger value="commissions">Commission History ({commissions.length})</TabsTrigger>
          <TabsTrigger value="payouts">Payout History ({payouts.length})</TabsTrigger>
          <TabsTrigger value="info">Agent Information</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <div className="grid gap-4 md:grid-cols-3">
            <Card className="admin-panel">
              <CardHeader>
                <CardTitle className="text-sm">Pending Commission</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="font-display text-2xl text-admin-orange">
                  {formatMoney(stats.pendingCommission)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Awaiting order delivery & payment</p>
              </CardContent>
            </Card>
            <Card className="admin-panel">
              <CardHeader>
                <CardTitle className="text-sm">Payable Commission</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="font-display text-2xl text-admin-blue">
                  {formatMoney(stats.payableCommission)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Ready for manual payout</p>
              </CardContent>
            </Card>
            <Card className="admin-panel">
              <CardHeader>
                <CardTitle className="text-sm">Paid Commission</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="font-display text-2xl text-admin-lime">
                  {formatMoney(stats.paidCommission)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Already settled</p>
              </CardContent>
            </Card>
          </div>
          <Card className="admin-panel mt-4">
            <CardHeader>
              <CardTitle className="text-base">Customer Referral Link</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <code className="break-all text-xs">{referralUrl}</code>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => copyText(referralUrl, "Referral link")}>
                  <Copy className="size-3.5" /> Copy
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    shareAgentCredentialsWhatsApp({
                      fullName: agent.fullName,
                      agentCode: agent.agentCode,
                      phone: agent.phone,
                      referralToken: agent.referralToken,
                    })
                  }
                >
                  <MessageCircle className="size-3.5" /> WhatsApp
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="products">
          <DataTable
            rows={products}
            exportName={`agent-${agent.agentCode}-prices`}
            columns={[
              {
                key: "name",
                label: "Product",
                render: (p) => (
                  <div>
                    <p className="font-medium">{p.name}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {p.code} · {p.category}
                      {p.subCategory ? ` / ${p.subCategory}` : ""}
                    </p>
                  </div>
                ),
              },
              {
                key: "originalPrice",
                label: "Original Price",
                exportType: "money",
                render: (p) => formatMoney(p.originalPrice),
              },
              {
                key: "agentSellingPrice",
                label: "Agent Price",
                exportType: "money",
                render: (p) => <span className="font-semibold">{formatMoney(p.agentSellingPrice)}</span>,
              },
              {
                key: "maxAllowedPrice",
                label: "Max Allowed",
                exportType: "money",
                render: (p) => formatMoney(p.maxAllowedPrice),
              },
              {
                key: "additionalMargin",
                label: "Added Margin",
                exportType: "money",
                render: (p) => (
                  <span className={p.additionalMargin > 0 ? "font-semibold text-admin-lime" : ""}>
                    +{formatMoney(p.additionalMargin)}
                  </span>
                ),
              },
              {
                key: "hasCustomPrice",
                label: "Status",
                render: (p) => (
                  <Badge variant="outline">
                    {p.hasCustomPrice ? "Custom Price" : "Default Price"}
                  </Badge>
                ),
              },
            ]}
          />
        </TabsContent>

        <TabsContent value="orders">
          <DataTable
            rows={orders}
            exportName={`agent-${agent.agentCode}-orders`}
            columns={[
              {
                key: "id",
                label: "Order",
                render: (o) => (
                  <Link
                    to="/admin/orders/$orderId"
                    params={{ orderId: o.id }}
                    className="font-semibold text-admin-blue hover:underline"
                  >
                    {o.id}
                  </Link>
                ),
              },
              { key: "customerName", label: "Customer", render: (o) => o.customerName },
              {
                key: "createdAt",
                label: "Date",
                render: (o) => formatDateTime(o.createdAt),
              },
              {
                key: "total",
                label: "Order Total",
                exportType: "money",
                render: (o) => formatMoney(o.total),
              },
              {
                key: "agentCommissionTotal",
                label: "Agent Commission",
                exportType: "money",
                render: (o) => (
                  <span className="font-semibold text-admin-lime">
                    {formatMoney(o.agentCommissionTotal ?? 0)}
                  </span>
                ),
              },
              {
                key: "status",
                label: "Status",
                render: (o) => <StatusBadge status={o.status} />,
              },
            ]}
          />
        </TabsContent>

        <TabsContent value="commissions">
          <DataTable
            rows={commissions}
            exportName={`agent-${agent.agentCode}-commissions`}
            columns={[
              { key: "orderId", label: "Order ID", render: (c) => <span className="font-semibold">{c.orderId}</span> },
              {
                key: "originalUnitPrice",
                label: "Original / Unit",
                exportType: "money",
                render: (c) => formatMoney(c.originalUnitPrice),
              },
              {
                key: "agentUnitPrice",
                label: "Agent / Unit",
                exportType: "money",
                render: (c) => formatMoney(c.agentUnitPrice),
              },
              { key: "quantity", label: "Qty", exportType: "number", render: (c) => c.quantity },
              {
                key: "totalEligibleMargin",
                label: "Total Margin",
                exportType: "money",
                render: (c) => formatMoney(c.totalEligibleMargin),
              },
              {
                key: "agentCommission",
                label: "Agent (80%)",
                exportType: "money",
                render: (c) => <span className="font-semibold text-admin-lime">{formatMoney(c.agentCommission)}</span>,
              },
              {
                key: "companyCommission",
                label: "Jersifit (20%)",
                exportType: "money",
                render: (c) => formatMoney(c.companyCommission),
              },
              {
                key: "status",
                label: "Status",
                render: (c) => <CommissionStatusBadge status={c.status} />,
              },
            ]}
          />
        </TabsContent>

        <TabsContent value="payouts">
          <DataTable
            rows={payouts}
            exportName={`agent-${agent.agentCode}-payouts`}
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
                render: (p) => <span className="font-semibold text-admin-lime">{formatMoney(p.amount)}</span>,
              },
              { key: "paymentMethod", label: "Method", render: (p) => p.paymentMethod ?? "—" },
              { key: "paymentReference", label: "UTR / Reference", render: (p) => p.paymentReference ?? "—" },
              { key: "notes", label: "Notes", render: (p) => p.notes ?? "—" },
            ]}
          />
        </TabsContent>

        <TabsContent value="info">
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="admin-panel">
              <CardHeader>
                <CardTitle className="text-base">Personal & Identity</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                         <p>Full Name <span className="float-right font-semibold">{agent.fullName}</span></p>
            <p>Agent Code <span className="float-right font-semibold">{agent.agentCode}</span></p>
            <p>
              Login Code{" "}
              <span className="float-right font-mono font-semibold text-admin-lime">
                {agent.loginCode || "Reset code to view"}
              </span>
            </p>
            <p>Phone <span className="float-right">{agent.phone}</span></p>
            <p>Email <span className="float-right">{agent.email}</span></p>
            <p>Address <span className="float-right">{agent.address || "—"}</span></p>
            <p>Status <span className="float-right capitalize">{agent.status}</span></p>
            <p>
              PAN Number{" "}
              <span className="float-right font-mono">
                {agent.panNumber || agent.panMasked || "—"}
              </span>
            </p>
            <p>
              Aadhaar Number{" "}
              <span className="float-right font-mono">
                {agent.aadhaarNumber || agent.aadhaarMasked || "—"}
              </span>
            </p>
              </CardContent>
            </Card>
            <Card className="admin-panel">
              <CardHeader>
                <CardTitle className="text-base">Restricted Bank & UPI Info</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <p>Account Holder <span className="float-right">{agent.accountHolderName || "—"}</span></p>
                <p>
                  Account Number{" "}
                  <span className="float-right font-mono">
                    {agent.bankAccountNumber || agent.bankAccountMasked || "—"}
                  </span>
                </p>
                <p>IFSC Code <span className="float-right font-mono">{agent.ifscCode || "—"}</span></p>
                <p>Bank Name <span className="float-right">{agent.bankName || "—"}</span></p>
                <p>Branch <span className="float-right">{agent.branchName || "—"}</span></p>
                {agent.upiQrUrl && (
                  <div className="pt-3">
                    <p className="mb-1 text-muted-foreground">UPI QR Code</p>
                    <img
                      src={resolveMediaUrl(agent.upiQrUrl)}
                      alt="Agent UPI QR"
                      className="h-36 w-36 rounded-xl border border-border object-contain bg-background p-1"
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </>
  );
}

// ============================================================
// 3. COMMISSIONS & MANUAL PAYOUTS MANAGEMENT PAGE
// ============================================================

export function CommissionsPayoutsPage() {
  const [commissions, setCommissions] = useState<AgentCommissionRow[]>([]);
  const [payouts, setPayouts] = useState<AgentPayoutRow[]>([]);
  const [agentsList, setAgentsList] = useState<SalesAgent[]>([]);
  const [summary, setSummary] = useState({
    pending: 0,
    payable: 0,
    paid: 0,
    reversed: 0,
    companyTotal: 0,
  });

  const [agentFilter, setAgentFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [orderSearch, setOrderSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);

  // Payout modal
  const [payoutOpen, setPayoutOpen] = useState(false);
  const [payoutAgentId, setPayoutAgentId] = useState("");
  const [payoutMethod, setPayoutMethod] = useState("UPI");
  const [payoutRef, setPayoutRef] = useState("");
  const [payoutDate, setPayoutDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payoutNotes, setPayoutNotes] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submittingPayout, setSubmittingPayout] = useState(false);
  const [qrPreview, setQrPreview] = useState<{ url: string; title: string } | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [commRes, payoutRes, agentRes] = await Promise.all([
        callBackendApi<{
          commissions: AgentCommissionRow[];
          total: number;
          summary: typeof summary;
        }>("admin.commissions.list", {
          agentId: agentFilter,
          status: statusFilter,
          orderId: orderSearch.trim() || undefined,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          page: page + 1,
          limit: 20,
        }),
        callBackendApi<{ payouts: AgentPayoutRow[] }>("admin.payouts.list", {
          agentId: agentFilter,
          page: 1,
          limit: 50,
        }),
        callBackendApi<{ agents: SalesAgent[] }>("admin.agents.list", { limit: 100 }),
      ]);
      setCommissions(commRes?.commissions ?? []);
      setTotal(commRes?.total ?? 0);
      if (commRes?.summary) setSummary(commRes.summary);
      setPayouts(payoutRes?.payouts ?? []);
      setAgentsList(agentRes?.agents ?? []);
    } catch (err: any) {
      toast.error(err?.message || "Could not load commissions");
    }
  }, [agentFilter, statusFilter, orderSearch, dateFrom, dateTo, page]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const markPayable = async (ids: string[]) => {
    try {
      await callBackendApi("admin.commissions.markPayable", { commissionIds: ids });
      toast.success("Marked commission as payable");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update commission status");
    }
  };

  const payableForSelectedAgent = useMemo(
    () =>
      commissions.filter(
        (c) => c.status === "payable" && (!payoutAgentId || c.agentId === payoutAgentId),
      ),
    [commissions, payoutAgentId],
  );

  const selectedPayableAmount = useMemo(
    () =>
      payableForSelectedAgent
        .filter((c) => selectedIds.includes(c.id))
        .reduce((s, c) => s + c.agentCommission, 0),
    [payableForSelectedAgent, selectedIds],
  );

  const openPayoutModal = () => {
    const firstPayableAgent =
      agentFilter !== "all"
        ? agentFilter
        : commissions.find((c) => c.status === "payable")?.agentId || "";
    setPayoutAgentId(firstPayableAgent);
    const matching = commissions
      .filter((c) => c.status === "payable" && c.agentId === firstPayableAgent)
      .map((c) => c.id);
    setSelectedIds(matching);
    setPayoutRef("");
    setPayoutNotes("");
    setPayoutOpen(true);
  };

  const submitPayout = async () => {
    if (!payoutAgentId || selectedIds.length === 0 || selectedPayableAmount <= 0) {
      toast.error("Select an agent and at least one payable commission row.");
      return;
    }
    if (!payoutRef.trim()) {
      toast.error("Enter a UTR / payment reference number.");
      return;
    }
    setSubmittingPayout(true);
    try {
      await callBackendApi("admin.payouts.record", {
        agentId: payoutAgentId,
        amount: selectedPayableAmount,
        paymentMethod: payoutMethod,
        paymentReference: payoutRef.trim(),
        payoutDate: new Date(payoutDate).toISOString(),
        notes: payoutNotes.trim() || undefined,
        commissionIds: selectedIds,
      });
      toast.success("Manual payout recorded");
      setPayoutOpen(false);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Payout failed");
    } finally {
      setSubmittingPayout(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Commissions & Payouts"
        description="Track 80/20 margin splits, mark delivered orders payable, and record manual bank/UPI payouts."
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => void loadAll()}>
              <RefreshCw className="size-4" />
              Refresh
            </Button>
            <Button onClick={openPayoutModal}>
              <Wallet className="size-4" />
              Record Manual Payout
            </Button>
          </div>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Pending Commission" value={formatMoney(summary.pending)} icon={Users} accent="orange" />
        <StatCard title="Payable Commission" value={formatMoney(summary.payable)} icon={Wallet} accent="blue" />
        <StatCard title="Paid to Agents" value={formatMoney(summary.paid)} icon={Check} accent="lime" />
        <StatCard
          title="Jersifit 20% Share"
          value={formatMoney(summary.companyTotal)}
          icon={TrendingUp}
          accent="teal"
        />
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Agent
          </label>
          <Select value={agentFilter} onValueChange={setAgentFilter}>
            <SelectTrigger className="w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Agents</SelectItem>
              {agentsList.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.fullName} ({a.agentCode})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Status
          </label>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="payable">Payable</SelectItem>
              <SelectItem value="paid">Paid</SelectItem>
              <SelectItem value="reversed">Reversed</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Order ID
          </label>
          <Input
            className="w-40"
            value={orderSearch}
            onChange={(e) => setOrderSearch(e.target.value)}
            placeholder="JF-..."
          />
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            From Date
          </label>
          <Input type="date" className="w-36" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            To Date
          </label>
          <Input type="date" className="w-36" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>
      </div>

      <Tabs defaultValue="commissions" className="space-y-4">
        <TabsList>
          <TabsTrigger value="commissions">Commissions ({total})</TabsTrigger>
          <TabsTrigger value="payouts">Payout History ({payouts.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="commissions">
          <DataTable
            rows={commissions}
            serverTotal={total}
            serverPage={page}
            onServerPageChange={setPage}
            pageSize={20}
            exportName="agent-commissions"
            columns={[
              {
                key: "orderId",
                label: "Order",
                render: (c) => (
                  <div>
                    <Link
                      to="/admin/orders/$orderId"
                      params={{ orderId: c.orderId }}
                      className="font-semibold text-admin-blue hover:underline"
                    >
                      {c.orderId}
                    </Link>
                    <p className="text-[10px] text-muted-foreground">{c.orderStatus ?? "—"}</p>
                  </div>
                ),
              },
              {
                key: "agentName",
                label: "Agent",
                render: (c) => (
                  <div>
                    <p className="font-medium">{c.agentName ?? "—"}</p>
                    <p className="text-[10px] text-muted-foreground">{c.agentCode}</p>
                  </div>
                ),
              },
              {
                key: "productName",
                label: "Product",
                render: (c) => (
                  <div>
                    <p className="text-xs font-medium">{c.productName ?? "Item"}</p>
                    <p className="text-[10px] text-muted-foreground">
                      Orig {formatMoney(c.originalUnitPrice)} → Agent {formatMoney(c.agentUnitPrice)} × {c.quantity}
                    </p>
                  </div>
                ),
              },
              {
                key: "totalEligibleMargin",
                label: "Margin",
                exportType: "money",
                render: (c) => formatMoney(c.totalEligibleMargin),
              },
              {
                key: "agentCommission",
                label: "Agent (80%)",
                exportType: "money",
                render: (c) => (
                  <span className="font-semibold text-admin-lime">
                    {formatMoney(c.agentCommission)}
                  </span>
                ),
              },
              {
                key: "companyCommission",
                label: "Jersifit (20%)",
                exportType: "money",
                render: (c) => formatMoney(c.companyCommission),
              },
              {
                key: "status",
                label: "Status",
                render: (c) => <CommissionStatusBadge status={c.status} />,
              },
              {
                key: "actions",
                label: "Action",
                exportable: false,
                render: (c) =>
                  c.status === "pending" ? (
                    <Button size="sm" variant="outline" onClick={() => void markPayable([c.id])}>
                      Mark Payable
                    </Button>
                  ) : null,
              },
                      {
          key: "upiQrUrl",
          label: "Scanner",
          exportable: false,
          render: (c) =>
            c.upiQrUrl ? (
              <button
                type="button"
                onClick={() =>
                  setQrPreview({
                    url: resolveMediaUrl(c.upiQrUrl),
                    title: `${c.agentName ?? "Agent"} (${c.agentCode ?? ""}) — UPI QR`,
                  })
                }
                className="flex size-10 items-center justify-center overflow-hidden rounded-lg border border-border bg-white p-0.5 transition hover:scale-105 hover:border-admin-blue"
                title="Click to zoom UPI QR"
              >
                <img
                  src={resolveMediaUrl(c.upiQrUrl)}
                  alt="QR"
                  className="size-full object-contain"
                />
              </button>
            ) : (
              <span className="text-xs text-muted-foreground">—</span>
            ),
        },
            ]}
          />
        </TabsContent>

        <TabsContent value="payouts">
          <DataTable
            rows={payouts}
            exportName="agent-payouts"
            columns={[
              {
                key: "payoutDate",
                label: "Payout Date",
                render: (p) => new Date(p.payoutDate).toLocaleDateString("en-IN"),
              },
              {
                key: "agentName",
                label: "Agent",
                render: (p) => `${p.agentName ?? "—"} (${p.agentCode ?? ""})`,
              },
              {
                key: "amount",
                label: "Amount Paid",
                exportType: "money",
                render: (p) => <span className="font-semibold text-admin-lime">{formatMoney(p.amount)}</span>,
              },
              { key: "paymentMethod", label: "Method", render: (p) => p.paymentMethod ?? "—" },
              { key: "paymentReference", label: "UTR / Reference", render: (p) => p.paymentReference ?? "—" },
              { key: "notes", label: "Notes", render: (p) => p.notes ?? "—" },
                      {
          key: "upiQrUrl",
          label: "Scanner",
          exportable: false,
          render: (p) =>
            p.upiQrUrl ? (
              <button
                type="button"
                onClick={() =>
                  setQrPreview({
                    url: resolveMediaUrl(p.upiQrUrl),
                    title: `${p.agentName ?? "Agent"} (${p.agentCode ?? ""}) — UPI QR`,
                  })
                }
                className="flex size-10 items-center justify-center overflow-hidden rounded-lg border border-border bg-white p-0.5 transition hover:scale-105 hover:border-admin-blue"
                title="Click to zoom UPI QR"
              >
                <img
                  src={resolveMediaUrl(p.upiQrUrl)}
                  alt="QR"
                  className="size-full object-contain"
                />
              </button>
            ) : (
              <span className="text-xs text-muted-foreground">—</span>
            ),
        },
            ]}
          />
        </TabsContent>
      </Tabs>

      {/* Manual Payout Modal */}
      <Dialog open={payoutOpen} onOpenChange={setPayoutOpen}>
        <DialogContent className="admin-dialog max-w-lg">
          <DialogHeader>
            <DialogTitle>Record Manual Agent Payout</DialogTitle>
            <DialogDescription>
              Payable commissions are settled atomically and marked as Paid.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2 text-xs">
            <label className="block space-y-1 font-medium">
              Select Agent
              <Select
                value={payoutAgentId}
                onValueChange={(id) => {
                  setPayoutAgentId(id);
                  setSelectedIds(
                    commissions
                      .filter((c) => c.status === "payable" && c.agentId === id)
                      .map((c) => c.id),
                  );
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Choose agent" />
                </SelectTrigger>
                <SelectContent>
                  {agentsList.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.fullName} ({a.agentCode})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>

            <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-border p-3">
              <p className="font-semibold">Payable Commissions ({payableForSelectedAgent.length})</p>
              {payableForSelectedAgent.length === 0 ? (
                <p className="text-muted-foreground">No payable commissions for this agent.</p>
              ) : (
                payableForSelectedAgent.map((c) => (
                  <label key={c.id} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(c.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, c.id] : prev.filter((x) => x !== c.id),
                          )
                        }
                      />
                      <span>
                        {c.orderId} · {c.productName ?? "Item"}
                      </span>
                    </span>
                    <span className="font-semibold text-admin-lime">
                      {formatMoney(c.agentCommission)}
                    </span>
                  </label>
                ))
              )}
            </div>

            <div className="rounded-xl border border-admin-lime/30 bg-admin-lime/10 p-3">
              <p className="text-muted-foreground">Total Payout Amount</p>
              <p className="font-display text-2xl text-admin-lime">
                {formatMoney(selectedPayableAmount)}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 font-medium">
                Payment Method
                <Select value={payoutMethod} onValueChange={setPayoutMethod}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="UPI">UPI</SelectItem>
                    <SelectItem value="Bank Transfer (IMPS/NEFT)">Bank Transfer (IMPS/NEFT)</SelectItem>
                    <SelectItem value="Cash">Cash</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <label className="space-y-1 font-medium">
                Payout Date
                <Input
                  type="date"
                  value={payoutDate}
                  onChange={(e) => setPayoutDate(e.target.value)}
                />
              </label>
            </div>

            <label className="block space-y-1 font-medium">
              Payment Reference / UTR Number *
              <Input
                value={payoutRef}
                onChange={(e) => setPayoutRef(e.target.value)}
                placeholder="UTR1234567890"
              />
            </label>

            <label className="block space-y-1 font-medium">
              Notes
              <Textarea
                rows={2}
                value={payoutNotes}
                onChange={(e) => setPayoutNotes(e.target.value)}
                placeholder="Monthly settlement notes..."
              />
            </label>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPayoutOpen(false)}>
                Cancel
              </Button>
              <Button disabled={submittingPayout} onClick={() => void submitPayout()}>
                {submittingPayout ? "Recording…" : "Confirm & Mark Paid"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <QrZoomDialog preview={qrPreview} onClose={() => setQrPreview(null)} />
    </>
  );
}