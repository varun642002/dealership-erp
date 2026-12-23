import { SearchX } from "lucide-react";
import { StatusPage } from "@/components/layout/StatusPage";

export default function NotFound() {
  return <StatusPage code="404" title="Page not found" text="This page does not exist yet, or the record was removed." icon={<SearchX />} />;
}
