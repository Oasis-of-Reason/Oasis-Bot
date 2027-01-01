"use client";
import { RefreshCw, Trophy } from "lucide-react";
import { useState } from "react";
import { useCommunityData } from "./use-community-data";

export function CookiesView({ quip }: { quip: string }) {
  const { data, error, loading, refresh } = useCommunityData<{ balance: number; rank: number | null; updatedAt: string; lastClaim: string | null }>("/api/cookies");
  const board = useCommunityData<{ leaders: { name: string; cookies: number; self: boolean }[] }>("/api/cookies/leaderboard");
  const [reward, setReward] = useState<{ day: string; amount: number } | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [failed, setFailed] = useState(false);
  const today = data?.updatedAt.slice(0, 10);
  const recent = reward && today && reward.day >= today ? reward : null;
  const claimed = !!recent || data?.lastClaim === today;

  async function claim() {
    if (!data || claimed || claiming) return;
    setClaiming(true);
    setFailed(false);
    try {
      const response = await fetch("/api/cookies", { method: "POST" });
      if (response.status === 401) return window.location.assign("/?notice=sign-in");
      if (!response.ok) throw Error("Claim unavailable");
      setReward(await response.json());
      void board.refresh();
    } catch {
      setFailed(true);
    } finally {
      setClaiming(false);
      void refresh();
    }
  }
  return <>
    <div className="page-heading"><div><h1>My cookies</h1></div></div>
    {error && <div className="data-error" role="alert">{error}<button onClick={() => void refresh()}>Try again</button></div>}
    <section className="rewards-panel" aria-label="Your cookie balance"><p className="eyebrow">COOKIE BALANCE</p><div className="rewards-number" aria-live="polite">{data ? data.balance.toLocaleString("en-GB") : loading ? <span className="number-loading">···</span> : "—"}</div><p className="rewards-unit">{data?.balance === 1 ? "cookie" : "cookies"}</p>
      {data && <p className="rewards-rank" aria-live="polite">
        <Trophy size={16} aria-hidden="true"/> Cookie rank
        <strong>{data.rank === null ? "Unranked" : "#" + data.rank.toLocaleString("en-GB")}</strong>
      </p>}
      <div className="balance-note">{quip}</div><button className="refresh-balance" disabled={loading || board.loading} onClick={() => { void refresh(); void board.refresh(); }}><RefreshCw size={14} className={loading ? "spinning" : ""}/>{loading ? "Loading balance…" : "Refresh balance"}</button></section>
    <button type="button" className="lazu-claim" disabled={!data || claimed || claiming} onClick={claim} aria-live="polite">
      {claiming ? "Asking Lazu…" : recent?.amount ? `You got ${recent.amount} ${recent.amount === 1 ? "cookie" : "cookies"}!`
        : data && claimed ? "Come back tomorrow for more free cookies!"
        : failed ? "Couldn’t confirm. Try again" : "Click here to get free cookies from Lazu! :3"}
    </button>
    <section className="cookie-leaders" aria-labelledby="leaders-title">
      <h2 id="leaders-title">Cookie leaderboard <span>Top 10</span></h2>
      {board.error && <div className="data-error" role="alert">{board.error}<button onClick={() => void board.refresh()}>Try again</button></div>}
      {board.loading && !board.data && <p role="status">Loading leaderboard…</p>}
      {board.data && (board.data.leaders.length ? <ol>
        {board.data.leaders.map((leader, index) => (
          <li key={index} className={leader.self ? "current-leader" : undefined}>
            <span className="leader-place" aria-label={"Rank " + (index + 1)}>{["🥇", "🥈", "🥉"][index] ?? "#" + (index + 1)}</span>
            <span className="leader-name"><bdi>{leader.name}</bdi>{leader.self && <small>You</small>}</span>
            <span className="leader-total">{leader.cookies.toLocaleString("en-GB")} {leader.cookies === 1 ? "cookie" : "cookies"}</span>
          </li>
        ))}
      </ol> : <p>No cookies have been earned yet. Be the first!</p>)}
    </section>
  </>;
}
