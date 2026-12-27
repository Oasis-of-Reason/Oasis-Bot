import { canDeleteEvent } from "@oasis/shared";
import { requireSession } from "@/lib/session";
import { getHostedEvents } from "@/lib/host-events";
import { HostedEvents } from "@/components/hosted-events";

export const metadata = { title: "My Events" };

export default async function HostedEventsPage() {
  const user = await requireSession();
  const events = await getHostedEvents();
  return <HostedEvents allowDelete={canDeleteEvent(user.role)} events={events} updatedAt={new Date().toISOString()}/>;
}
