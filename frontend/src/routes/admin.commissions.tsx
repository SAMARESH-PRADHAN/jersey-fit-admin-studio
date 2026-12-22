import { createFileRoute } from "@tanstack/react-router";
import { CommissionsPayoutsPage } from "@/components/admin/agents-pages";

export const Route = createFileRoute("/admin/commissions")({
  head: () => ({
    meta: [{ title: "Commissions & Payouts | Jersifit Admin" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: CommissionsPayoutsPage,
});