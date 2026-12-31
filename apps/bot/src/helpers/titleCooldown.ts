import { EventError } from "./cohosts";

const cooldown = 5 * 60_000;

export function checkTitleCooldown(last: Date | null, now = Date.now()) {
  if (last && now - last.getTime() < cooldown) {
    const seconds = Math.ceil((last.getTime() + cooldown - now) / 1000);
    throw new EventError(429, `Titles can change once every five minutes. Try again in ${Math.floor(seconds / 60)}m ${seconds % 60}s.`);
  }
}

// Apply the predicate and timestamp in the same write, across Discord and website edits.
export function titleChange(changed: boolean, now = new Date()) {
  if (!changed) return { where: {}, data: {} };
  return {
    where: { OR: [{ lastTitleChangeTime: null }, { lastTitleChangeTime: { lte: new Date(+now - cooldown) } }] },
    data: { lastTitleChangeTime: now },
  };
}
