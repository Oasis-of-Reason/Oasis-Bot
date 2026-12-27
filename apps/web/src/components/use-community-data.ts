"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export function useCommunityData<T>(endpoint: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const active = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (active.current) return;
    const controller = new AbortController(); active.current = controller;
    setLoading(true);
    try {
      const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
      if (response.status === 401) { setData(null); window.location.assign("/?notice=sign-in"); return; }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Something went wrong. Please try again.");
      setData(result); setError(null);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Please try again.");
    } finally { if (active.current === controller) { active.current = null; setLoading(false); } }
  }, [endpoint]);
  useEffect(() => {
    void refresh();
    const onVisible = () => { if (!document.hidden) void refresh(); };
    const interval = window.setInterval(onVisible, 60_000);
    window.addEventListener("focus", onVisible); document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(interval); window.removeEventListener("focus", onVisible); document.removeEventListener("visibilitychange", onVisible); active.current?.abort(); active.current = null; };
  }, [refresh]);
  return { data, error, loading, refresh };
}
