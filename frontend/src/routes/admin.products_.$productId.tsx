import { createFileRoute } from "@tanstack/react-router";
import { ProductDetailPage } from "@/components/admin/pages";

export const Route = createFileRoute("/admin/products_/$productId")({
  head: () => ({ meta: [{ title: "Product Details | Jersifit Admin" }, { name: "description", content: "Review and edit a Jersifit catalog product." }, { name: "robots", content: "noindex, nofollow" }, { property: "og:title", content: "Product Details | Jersifit Admin" }, { property: "og:description", content: "Jersifit product details." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: ProductDetailPage,
});