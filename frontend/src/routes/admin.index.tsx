import { createFileRoute } from "@tanstack/react-router";
import { DashboardPage } from "@/components/admin/pages";

export const Route = createFileRoute("/admin/")({
  head: () => ({ meta: [{ title: "Admin Overview | Jersifit" }, { name: "description", content: "Jersifit revenue, fulfilment, catalog and customer overview." }, { name: "robots", content: "noindex, nofollow" }, { property: "og:title", content: "Admin Overview | Jersifit" }, { property: "og:description", content: "Jersifit operations overview." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: DashboardPage,
});