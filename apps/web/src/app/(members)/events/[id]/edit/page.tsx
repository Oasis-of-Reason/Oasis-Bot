import { getEditableEvent } from "@/lib/host-events";
import { EventForm } from "@/components/event-form";

export const metadata = { title: "Edit Event" };

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getEditableEvent(Number(id));
  return <EventForm key={event.id} initial={event}/>;
}
