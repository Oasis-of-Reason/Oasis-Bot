import assert from "node:assert/strict";
import { test } from "node:test";
import { publicCalendarEvent } from "../apps/web/src/lib/public-calendar";

test("public calendar exposes schedule fields and UTC seconds without member context", () => {
  const event = {
    id: 7, title: "こいこい", type: "VRCHAT", subtype: "SOCIAL", activity: null,
    startTime: "2027-01-01T00:00:00.000Z", lengthMinutes: 60, signupCount: 4, capacity: 20,
    platforms: ["PCVR"], requirements: "medium", participation: "host" as const,
    url: "https://discord.com/channels/123/456", publishedAt: null, hostId: "private",
  };
  assert.deepEqual(publicCalendarEvent(event), {
    id: 7, title: "こいこい", type: "VRCHAT", subtype: "SOCIAL", activity: null,
    startTime: event.startTime, startUnix: 1798761600, endUnix: 1798765200, lengthMinutes: 60,
    signupCount: 4, capacity: 20, platforms: ["PCVR"], requirements: "medium",
  });
  assert.equal(publicCalendarEvent({ ...event, lengthMinutes: null }).endUnix, null);
});
