import { createFileRoute } from "@tanstack/react-router";
import { StoreSettingsPage } from "@/components/admin/pages";

export const Route = createFileRoute("/admin/settings")({
  head: () => ({ meta: [{ title: "Settings | Jersifit Admin" }, { name: "description", content: "Update Jersifit store details, tax rate and demo backups." }, { name: "robots", content: "noindex, nofollow" }, { property: "og:title", content: "Settings | Jersifit Admin" }, { property: "og:description", content: "Jersifit store settings." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: StoreSettingsPage,
});