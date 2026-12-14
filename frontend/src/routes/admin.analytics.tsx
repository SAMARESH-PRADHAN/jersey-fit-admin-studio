import { createFileRoute } from "@tanstack/react-router";
import { AnalyticsPage } from "@/components/admin/pages";

export const Route = createFileRoute("/admin/analytics")({
  head: () => ({ meta: [{ title: "Analytics | Jersifit Admin" }, { name: "description", content: "Jersifit sales, product and customer analytics." }, { name: "robots", content: "noindex, nofollow" }, { property: "og:title", content: "Analytics | Jersifit Admin" }, { property: "og:description", content: "Jersifit business analytics." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AnalyticsPage,
});