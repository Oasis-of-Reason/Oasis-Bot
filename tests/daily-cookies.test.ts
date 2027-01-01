import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyReward } from "../apps/bot/src/helpers/dailyCookies";

test("Lazu awards one to five cookies with an exact mean of two", () => {
  const rewards = Array.from({ length: 100 }, (_, roll) => dailyReward(roll));
  assert.deepEqual([...new Set(rewards)], [1, 2, 3, 4, 5]);
  assert.equal(rewards.reduce((sum, amount) => sum + amount, 0) / rewards.length, 2);
});
