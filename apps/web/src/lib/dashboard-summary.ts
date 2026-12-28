export function cookieShare(balance: number, total: number) {
  if (balance <= 0 || total <= 0) return "0%";
  const share = balance / total;
  if (share < 0.0001) return "<0.01%";
  return share.toLocaleString("en-GB", { style: "percent", maximumFractionDigits: 2 });
}

export function attendanceSummary(starts: number[], now: Date) {
  const months = Array.from({ length: 6 }, (_, i) => ({
    date: new Date(now.getFullYear(), now.getMonth() - 5 + i, 1),
    count: 0,
  }));
  const days = new Map<string, { count: number; latest: number }>();
  const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long" });
  for (const time of starts) {
    const start = new Date(time);
    const day = weekday.format(start);
    const previous = days.get(day);
    days.set(day, { count: (previous?.count ?? 0) + 1, latest: Math.max(previous?.latest ?? time, time) });
    const age = (now.getFullYear() - start.getFullYear()) * 12 + now.getMonth() - start.getMonth();
    if (age >= 0 && age < 6) months[5 - age].count++;
  }
  const favourite = [...days].sort(([, a], [, b]) => b.count - a.count || b.latest - a.latest)[0]?.[0];
  return { months, favourite };
}
