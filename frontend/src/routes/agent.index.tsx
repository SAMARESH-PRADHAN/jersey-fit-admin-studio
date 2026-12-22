import { createFileRoute } from "@tanstack/react-router";
import { AgentDashboardPage } from "@/components/agent/agent-portal";

export const Route = createFileRoute("/agent/")({
  head: () => ({
    meta: [{ title: "Dashboard | Jersifit Agent" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AgentDashboardPage,
});