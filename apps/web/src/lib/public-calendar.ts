import type { CalendarEvent } from "@oasis/shared";

// Explicit allowlist so future member-only fields never enter the public feed.
export function publicCalendarEvent(event: CalendarEvent) {
  const startUnix = Math.floor(Date.parse(event.startTime) / 1000);
  return {
    id: event.id, title: event.title, type: event.type, subtype: event.subtype,
    activity: event.activity, platforms: event.platforms ?? [], requirements: event.requirements ?? null,
    startTime: event.startTime, startUnix, lengthMinutes: event.lengthMinutes,
    endUnix: event.lengthMinutes ? startUnix + event.lengthMinutes * 60 : null,
    signupCount: event.signupCount, capacity: event.capacity,
  };
}
