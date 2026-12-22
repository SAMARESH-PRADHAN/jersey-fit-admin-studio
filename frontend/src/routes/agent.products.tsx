import { createFileRoute } from "@tanstack/react-router";
import { AgentProductsPage } from "@/components/agent/agent-portal";

export const Route = createFileRoute("/agent/products")({
  head: () => ({
    meta: [{ title: "My Products | Jersifit Agent" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AgentProductsPage,
});