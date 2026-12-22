import { createFileRoute } from "@tanstack/react-router";
import { AgentOrdersPage } from "@/components/agent/agent-portal";

export const Route = createFileRoute("/agent/orders")({
  head: () => ({
    meta: [{ title: "My Orders | Jersifit Agent" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AgentOrdersPage,
});