import { createFileRoute } from "@tanstack/react-router";
import { ProductNewPage } from "@/components/admin/pages";

export const Route = createFileRoute("/admin/products_/new")({
  head: () => ({ meta: [{ title: "Add Product | Jersifit Admin" }, { name: "description", content: "Create a Jersifit catalog product." }, { name: "robots", content: "noindex, nofollow" }, { property: "og:title", content: "Add Product | Jersifit Admin" }, { property: "og:description", content: "Create a Jersifit catalog product." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: ProductNewPage,
});