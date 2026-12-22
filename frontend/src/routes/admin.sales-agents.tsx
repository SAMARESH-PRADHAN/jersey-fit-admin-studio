import { createFileRoute } from "@tanstack/react-router";
import { SalesAgentsPage } from "@/components/admin/agents-pages";

export const Route = createFileRoute("/admin/sales-agents")({
  head: () => ({
    meta: [{ title: "Sales Agents | Jersifit Admin" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: SalesAgentsPage,
});