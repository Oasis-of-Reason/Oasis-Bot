"use client";
import { Cookie, RefreshCw, Sparkles, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useCommunityData } from "./use-community-data";

export function CookiesView({ name }: { name: string }) {
  const { data, error, loading, refresh } = useCommunityData<{ balance: number; updatedAt: string }>("/api/cookies");
  return <>
    <div className="page-heading"><div><p className="eyebrow">A LITTLE SOMETHING SWEET</p><h1>Your cookie jar<span className="heading-dot">.</span></h1><p>All yours, {name}. Every last crumb.</p></div></div>
    {error && <div className="data-error" role="alert">{error}<button onClick={() => void refresh()}>Try again</button></div>}
    <section className="cookie-panel" aria-label="Your cookie balance"><div className="cookie-orbit orbit-one"/><div className="cookie-orbit orbit-two"/><Sparkles className="cookie-sparkle" size={27}/><div className="cookie-art" aria-hidden="true"><Cookie size={95} strokeWidth={1.2}/></div><p className="eyebrow">YOUR OASIS BALANCE</p><div className="cookie-number" aria-live="polite">{data ? data.balance.toLocaleString("en-GB") : loading ? <span className="number-loading">···</span> : "—"}</div><p className="cookie-unit">{data?.balance === 1 ? "cookie" : "cookies"}</p><div className="balance-note"><ShieldCheck size={15}/>The same balance you see in Discord.</div><button className="refresh-balance" disabled={loading} onClick={() => void refresh()}><RefreshCw size={14} className={loading ? "spinning" : ""}/>{loading ? "Checking your jar…" : "Refresh balance"}</button></section>
    <div className="cookie-afterword"><h2>Cookies are better with company.</h2><p>Your balance updates as you take part in Oasis. While you’re here, see what your community has planned.</p><Link className="button button-ghost" href="/calendar">Explore the calendar</Link></div>
  </>;
}
