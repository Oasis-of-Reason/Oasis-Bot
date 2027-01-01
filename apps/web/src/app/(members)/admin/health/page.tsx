import { canViewTeam } from "@oasis/shared";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/session";
import { BotHealthView } from "@/components/bot-health";
import "./health.css";

export const metadata = { title: "Bot Health" };

export default async function HealthPage() {
  const user = await requireSession();
  if (!canViewTeam(user.role)) redirect("/dashboard");
  return <BotHealthView canLogin={user.role === "Admin"}/>;
}
