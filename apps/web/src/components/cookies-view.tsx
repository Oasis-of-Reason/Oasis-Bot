"use client";
import { RefreshCw, Trophy } from "lucide-react";
import { useCommunityData } from "./use-community-data";

export function CookiesView({ quip }: { quip: string }) {
  const { data, error, loading, refresh } = useCommunityData<{ balance: number; rank: number | null; updatedAt: string }>("/api/cookies");
  const board = useCommunityData<{ leaders: { name: string; cookies: number; self: boolean }[] }>("/api/cookies/leaderboard");
  return <>
    <div className="page-heading"><div><h1>My cookies</h1></div></div>
    {error && <div className="data-error" role="alert">{error}<button onClick={() => void refresh()}>Try again</button></div>}
    <section className="rewards-panel" aria-label="Your cookie balance"><p className="eyebrow">COOKIE BALANCE</p><div className="rewards-number" aria-live="polite">{data ? data.balance.toLocaleString("en-GB") : loading ? <span className="number-loading">···</span> : "—"}</div><p className="rewards-unit">{data?.balance === 1 ? "cookie" : "cookies"}</p>
      {data && <p className="rewards-rank" aria-live="polite">
        <Trophy size={16} aria-hidden="true"/> Cookie rank
        <strong>{data.rank === null ? "Unranked" : "#" + data.rank.toLocaleString("en-GB")}</strong>
      </p>}
      <div className="balance-note">{quip}</div><button className="refresh-balance" disabled={loading || board.loading} onClick={() => { void refresh(); void board.refresh(); }}><RefreshCw size={14} className={loading ? "spinning" : ""}/>{loading ? "Loading balance…" : "Refresh balance"}</button></section>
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
