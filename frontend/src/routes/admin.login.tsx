import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "@/components/admin/pages";

export const Route = createFileRoute("/admin/login")({
  head: () => ({ meta: [{ title: "Admin Sign In | Jersifit" }, { name: "description", content: "Sign in to the Jersifit demo admin workspace." }, { name: "robots", content: "noindex, nofollow" }, { property: "og:title", content: "Admin Sign In | Jersifit" }, { property: "og:description", content: "Jersifit admin demo access." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: LoginPage,
});