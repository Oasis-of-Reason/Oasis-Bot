"use client";
import { useEffect, useState } from "react";

export function MonthlyAttendance({ starts }: { starts: number[] }) {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    setCount(starts.filter(start => start >= first).length);
  }, [starts]);
  return <>{count?.toLocaleString("en-GB") ?? "—"}</>;
}
