import { createFileRoute } from "@tanstack/react-router";
import { AgentProfilePage } from "@/components/agent/agent-portal";

export const Route = createFileRoute("/agent/profile")({
  head: () => ({
    meta: [{ title: "My Profile | Jersifit Agent" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AgentProfilePage,
});