// Check offsets on both sides of the chosen day. A clock change can skip
// a local minute or give it two distinct UTC instants.
export function localStarts(day: string, time: string): Date[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) return [];
  const wall = Date.parse(day + "T" + time + ":00Z");
  if (!Number.isFinite(wall)) return [];
  const offsets = new Set([-1, 0, 1].map(d => new Date(wall + d * 86400000).getTimezoneOffset()));
  return [...offsets].map(offset => new Date(wall + offset * 60000))
    .filter(date => new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16) === day + "T" + time)
    .sort((a, b) => +a - +b);
}
