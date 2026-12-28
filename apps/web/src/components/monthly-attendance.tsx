"use client";
import { useEffect, useState } from "react";

import { CalendarHeart } from "lucide-react";
import { attendanceSummary } from "@/lib/dashboard-summary";
import { Stat } from "./dashboard-stat";

export function MonthlyAttendance({ starts, children }: { starts: number[]; children: React.ReactNode }) {
  const [summary, setSummary] = useState<ReturnType<typeof attendanceSummary> | null>(null);
  useEffect(() => {
    setSummary(attendanceSummary(starts, new Date()));
  }, [starts]);
  const months = summary?.months ?? [];
  const peak = Math.max(1, ...months.map(m => m.count));
  return <>
    <dl className="dashboard-stats">
      {children}
      <Stat icon={CalendarHeart} label="Favourite day of the week" value={summary?.favourite ?? "—"}/>
    </dl>
    <figure className="attendance-history">
      <figcaption>Monthly attendance <span>Last 6 months</span></figcaption>
      <ol>{months.map(({ date, count }) => (
        <li key={date.getTime()}>
          <div className="attendance-column">
            <strong>{count.toLocaleString("en-GB")}</strong>
            <div aria-hidden="true" style={{ height: (count / peak * 100) + "%" }}/>
          </div>
          <time dateTime={date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0")}
            title={date.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}>
            {date.toLocaleDateString("en-GB", { month: "short" })}
          </time>
        </li>
      ))}</ol>
    </figure>
  </>;
}
