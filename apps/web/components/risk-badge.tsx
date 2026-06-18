import { Badge } from "./ui";

export function RiskBadge({ level }: { level?: string }) {
  const tone = level === "critical" || level === "high" ? "red" : level === "medium" ? "yellow" : "green";
  return <Badge tone={tone}>{level ?? "low"} risk</Badge>;
}

export function StatusBadge({ status }: { status?: string }) {
  const tone = status === "approved" || status === "completed" || status === "online" ? "green" : status === "pending" || status === "waiting_for_human" || status === "blocked" ? "yellow" : status === "rejected" || status === "failed" || status === "error" ? "red" : "slate";
  return <Badge tone={tone}>{status?.replaceAll("_", " ") ?? "unknown"}</Badge>;
}
