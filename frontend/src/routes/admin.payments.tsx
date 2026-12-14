import { createFileRoute } from "@tanstack/react-router";
import { PaymentsPage } from "@/components/admin/pages";

export const Route = createFileRoute("/admin/payments")({
  head: () => ({ meta: [{ title: "Payments | Jersifit Admin" }, { name: "description", content: "Jersifit payment collection and balances." }, { name: "robots", content: "noindex, nofollow" }, { property: "og:title", content: "Payments | Jersifit Admin" }, { property: "og:description", content: "Jersifit payment records." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: PaymentsPage,
});