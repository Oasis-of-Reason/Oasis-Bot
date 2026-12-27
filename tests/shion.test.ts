import { test } from "node:test";
import assert from "node:assert/strict";
import { shionLines } from "../apps/web/src/lib/shion-lines";

test("the cookie page has 20 distinct Shion lines", () => {
  assert.equal(shionLines.length, 20);
  assert.equal(new Set(shionLines).size, 20);
  assert.ok(shionLines.every(line => line.includes("Shion")));
});
