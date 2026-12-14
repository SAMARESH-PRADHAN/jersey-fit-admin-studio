import { createFileRoute } from "@tanstack/react-router";
import { ShowcasePage } from "@/components/admin/pages";

export const Route = createFileRoute("/admin/our-customers")({
  head: () => ({ meta: [{ title: "Our Customers | Jersifit Admin" }, { name: "description", content: "Manage customer stories shown on Jersifit." }, { name: "robots", content: "noindex, nofollow" }, { property: "og:title", content: "Our Customers | Jersifit Admin" }, { property: "og:description", content: "Jersifit customer showcase manager." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: ShowcasePage,
});