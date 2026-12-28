import type { LucideIcon } from "lucide-react";

export function Stat({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string | number }) {
  return <div className="dashboard-stat">
    <dt><Icon size={18} aria-hidden/>{label}</dt>
    <dd>{typeof value === "number" ? value.toLocaleString("en-GB") : value}</dd>
  </div>;
}
