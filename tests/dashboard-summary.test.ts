import assert from "node:assert/strict";
import { test } from "node:test";
import { attendanceSummary, cookieShare } from "../apps/web/src/lib/dashboard-summary";

test("six local calendar months include empty months and span New Year", () => {
  const now = new Date(2026, 1, 15);
  const starts = [
    +new Date(2025, 7, 31, 23, 59), +new Date(2025, 8, 1),
    +new Date(2026, 0, 31, 23, 59), +new Date(2026, 1, 1),
  ];
  const { months, favourite } = attendanceSummary(starts, now);
  assert.deepEqual(months.map(m => m.count), [1, 0, 0, 0, 1, 1]);
  assert.equal(favourite, "Sunday");
  assert.equal(attendanceSummary([], now).favourite, undefined);
  assert.equal(attendanceSummary(starts.slice(1, 3), now).favourite, "Saturday");
});

test("cookie shares handle small balances, debt and empty communities", () => {
  assert.equal(cookieShare(1, 3), "33.33%");
  assert.equal(cookieShare(1, 50000), "<0.01%");
  assert.equal(cookieShare(-5, 50), "0%");
  assert.equal(cookieShare(0, 0), "0%");
});
