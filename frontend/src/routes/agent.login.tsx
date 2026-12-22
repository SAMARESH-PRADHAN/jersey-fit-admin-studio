import { createFileRoute } from "@tanstack/react-router";
import { AgentLoginPage } from "@/components/agent/agent-portal";

export const Route = createFileRoute("/agent/login")({
  head: () => ({
    meta: [{ title: "Agent Login | Jersifit" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AgentLoginPage,
});