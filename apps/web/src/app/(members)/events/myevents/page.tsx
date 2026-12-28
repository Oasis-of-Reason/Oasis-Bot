import { canDeleteEvent } from "@oasis/shared";
import { requireSession } from "@/lib/session";
import { getHostedEvents } from "@/lib/host-events";
import { HostedEvents } from "@/components/hosted-events";

export const metadata = { title: "My Events" };

export default async function HostedEventsPage({ searchParams }: {
  searchParams: Promise<{ tab?: string; page?: string; published?: string; copy?: string }>;
}) {
  const user = await requireSession();
  const params = await searchParams;
  const published = params.tab === "published" || !!params.published;
  const data = await getHostedEvents(published, Number(params.page), Number(published ? params.published : params.copy));
  return <HostedEvents key={JSON.stringify(params)} allowDelete={canDeleteEvent(user.role)} data={data} updatedAt={new Date().toISOString()}/>;
}
