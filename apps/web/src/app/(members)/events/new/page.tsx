import { redirect } from "next/navigation";
import { canHost } from "@oasis/shared";
import { requireSession } from "@/lib/session";
import { EventForm } from "@/components/event-form";

export const metadata = { title: "Create New Event" };

export default async function NewEventPage() {
  const user = await requireSession();
  if (!canHost(user.role)) redirect("/dashboard");
  return <EventForm host={user.displayName}/>;
}
