

import { createFileRoute } from "@tanstack/react-router";
import { RuleEditor } from "@/components/admin/rule-editor";

export const Route = createFileRoute("/admin/discounts")({
  head: () => ({ meta: [{ title: "Discounts | Jersifit Admin" }, { name: "description", content: "Manage Jersifit bulk discounts for customisable products." }, { name: "robots", content: "noindex, nofollow" }, { property: "og:title", content: "Discounts | Jersifit Admin" }, { property: "og:description", content: "Jersifit volume pricing rules." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <RuleEditor kind="discounts" />,
});