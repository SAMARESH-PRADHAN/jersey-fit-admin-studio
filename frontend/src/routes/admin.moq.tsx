import { createFileRoute } from "@tanstack/react-router";
// import { RuleEditorPage } from "@/components/admin/pages";
import { RuleEditor } from "@/components/admin/rule-editor";
export const Route = createFileRoute("/admin/moq")({
  head: () => ({ meta: [{ title: "MOQ Settings | Jersifit Admin" }, { name: "description", content: "Set minimum and maximum order quantities by family and category." }, { name: "robots", content: "noindex, nofollow" }, { property: "og:title", content: "MOQ Settings | Jersifit Admin" }, { property: "og:description", content: "Jersifit order quantity settings." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <RuleEditor kind="moq" />,
});