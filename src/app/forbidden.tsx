import { ShieldAlert } from "lucide-react";
import { StatusPage } from "@/components/layout/StatusPage";

export default function Forbidden() {
  return <StatusPage code="403" title="Access denied" text="Your role does not have permission to view this page." icon={<ShieldAlert />} />;
}
