import { createFileRoute } from "@tanstack/react-router";
import { AgentEarningsPage } from "@/components/agent/agent-portal";

export const Route = createFileRoute("/agent/earnings")({
  head: () => ({
    meta: [{ title: "My Earnings | Jersifit Agent" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AgentEarningsPage,
});