import { test } from "node:test";
import assert from "node:assert/strict";
import { parseChanges } from "../apps/web/src/lib/preferences";

test("bot preferences accept the slash command bounds and independent switches", () => {
  for (const reminderMinutesBefore of [0, 1, 30, 1440]) {
    assert.deepEqual(parseChanges({ reminderMinutesBefore }), { reminderMinutesBefore });
  }
  const switches = { reminderNotifications: false, eventStartingNotifications: true };
  assert.deepEqual(parseChanges(switches), switches);
});

test("bot preferences reject invalid types, out-of-range minutes and account overrides", () => {
  for (const value of [null, [], {}, { id: "someone", reminderNotifications: false }, { userId: "someone" },
    { reminderNotifications: 0 }, { eventStartingNotifications: "false" },
    ...[-1, 1441, 3.5, "30", null, false].map(reminderMinutesBefore => ({ reminderMinutesBefore }))]) {
    assert.equal(parseChanges(value), null);
  }
});
