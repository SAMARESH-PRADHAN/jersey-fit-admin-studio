import { createFileRoute } from "@tanstack/react-router";
import { CouponsPage } from "@/components/admin/pages";

export const Route = createFileRoute("/admin/coupons")({
  head: () => ({ meta: [{ title: "Coupons | Jersifit Admin" }, { name: "description", content: "Manage Jersifit coupon offers and usage limits." }, { name: "robots", content: "noindex, nofollow" }, { property: "og:title", content: "Coupons | Jersifit Admin" }, { property: "og:description", content: "Jersifit coupon management." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: CouponsPage,
});