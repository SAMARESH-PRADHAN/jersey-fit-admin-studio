import { createFileRoute } from "@tanstack/react-router";
import { CategoriesPage } from "@/components/admin/pages";

export const Route = createFileRoute("/admin/categories")({
  head: () => ({ meta: [{ title: "Categories | Jersifit Admin" }, { name: "description", content: "Manage Jersifit product categories and subcategories." }, { name: "robots", content: "noindex, nofollow" }, { property: "og:title", content: "Categories | Jersifit Admin" }, { property: "og:description", content: "Jersifit category management." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: CategoriesPage,
});