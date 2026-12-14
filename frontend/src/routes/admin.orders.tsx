import { createFileRoute } from "@tanstack/react-router";
import { OrdersPage } from "@/components/admin/pages";

export const Route = createFileRoute("/admin/orders")({
  head: () => ({ meta: [{ title: "Orders | Jersifit Admin" }, { name: "description", content: "Review Jersifit customer orders and fulfilment." }, { name: "robots", content: "noindex, nofollow" }, { property: "og:title", content: "Orders | Jersifit Admin" }, { property: "og:description", content: "Jersifit order management." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: OrdersPage,
});