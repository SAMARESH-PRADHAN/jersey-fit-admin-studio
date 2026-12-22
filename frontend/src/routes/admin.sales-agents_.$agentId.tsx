import { createFileRoute } from "@tanstack/react-router";
import { AgentDetailPage } from "@/components/admin/agents-pages";

export const Route = createFileRoute("/admin/sales-agents_/$agentId")({
  head: () => ({
    meta: [{ title: "Agent Details | Jersifit Admin" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AgentDetailPage,
});