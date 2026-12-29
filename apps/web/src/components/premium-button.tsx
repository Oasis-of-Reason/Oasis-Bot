"use client";
import { useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { Crown } from "lucide-react";
import { premiumCost } from "@oasis/shared";
import { usePremium } from "./use-premium";

function Jackpot() {
  return <div className="jackpot" aria-hidden="true">
    {Array.from({ length: 64 }, (_, i) => {
      const angle = i * 2.4;
      const radius = 32 + (i * 17 % 40);
      return <span key={i} style={{
        "--x": Math.cos(angle) * radius + "vmax", "--y": Math.sin(angle) * radius + "vmax",
        "--spin": (i % 2 ? 720 : -540) + "deg", animationDelay: i * 11 + "ms",
      } as CSSProperties}>{["🍪", "👑", "💎", "🍪"][i % 4]}</span>;
    })}
  </div>;
}

export function PremiumButton({ expires, balance }: { expires: number; balance: number }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [party, setParty] = useState(false);
  const [message, setMessage] = useState("");
  const active = usePremium(expires);

  async function buy() {
    if (busy || party) return;
    setMessage("");
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    setBusy(true);
    try {
      const response = await fetch("/api/premium", {
        method: "POST", headers: { "x-premium-expiry": String(expires) },
      });
      const result = await response.json();
      if (!response.ok) return setMessage(result.error);
      setParty(true);
      setTimeout(() => setParty(false), 2700);
      setMessage("VIP activated! " + result.balance + " cookies remaining.");
    } catch {
      setMessage("Couldn’t confirm your purchase. Refresh to check your subscription.");
    } finally {
      router.refresh();
      setBusy(false);
    }
  }

  return <section className="premium-stage" data-subscribed={active} aria-label="Oasis Premium">
    {party && <Jackpot/>}
    <button type="button" className={"premium-button" + (party ? " celebrating" : "")}
      onClick={buy} disabled={busy || party} onBlur={() => setConfirming(false)}
      onKeyDown={event => {
        if (event.key === "Escape") setConfirming(false);
        if (event.key === "Enter" && event.repeat) event.preventDefault();
      }}>
      <span className="premium-crest"><Crown size={52} fill="currentColor"/></span>
      <span>{confirming ? "Oasis Premium" : active ? "Extend" : "Subscribe to"}</span>
      <strong aria-live="polite">{confirming ? "Are you sure?" : "Oasis Premium"}</strong>
      <span className="premium-price"><span aria-hidden="true">🍪</span> {premiumCost} cookies for one month</span>
    </button>
    <div className="premium-status" role="status">
      {busy ? "Checking with Discord…" : message || (balance < premiumCost && "You have " + balance + " of " + premiumCost + " cookies.")}
      {active && <p>VIP until {new Date(expires).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" })}</p>}
    </div>
  </section>;
}
