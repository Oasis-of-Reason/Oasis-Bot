"use client";
import { useState, type FormEvent } from "react";
import { Bot, Globe, RefreshCw } from "lucide-react";
import type { HealthReport, ServiceInfo } from "@oasis/shared";
import { VRChatIcon } from "./brand";
import { useCommunityData } from "./use-community-data";

const endpoint = "/api/admin/health";

function Status({ label, good }: { label: string; good?: boolean }) {
  return <span className="health-status" data-good={good}>{label}</span>;
}

function ServiceCard({ name, info, online }: { name: string; info?: ServiceInfo | null; online?: boolean }) {
  const Icon = name === "Discord bot" ? Bot : Globe;
  const time = info?.deployedAt ?? info?.startedAt;
  const label = online === undefined ? "Checking…" : online ? "Online" : info ? "Offline" : "Unreachable";
  return <section>
    <div className="health-heading"><Icon size={22}/><h2>{name}</h2><Status label={label} good={online}/></div>
    <dl>
      <div><dt>Version</dt><dd>{info?.version ?? "—"}</dd></div>
      <div><dt>{info && !info.deployedAt ? "Last started" : "Last deployed"}</dt>
        <dd>{time ? <time dateTime={time}>{new Date(time).toLocaleString("en-GB", {
          day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short",
        })}</time> : "—"}</dd></div>
    </dl>
  </section>;
}

export function BotHealthView({ canLogin }: { canLogin: boolean }) {
  const { data, error, loading, refresh } = useCommunityData<HealthReport>(endpoint);
  const [method, setMethod] = useState<"totp" | "emailotp" | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const report = error ? null : data;
  const bot = report?.bot;
  const connected = bot?.vrchat === "connected";
  const disabled = !canLogin || busy || !bot?.configured || bot.vrchat !== "disconnected";

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const form = event.currentTarget;
    const code = method ? new FormData(form).get("code") : "";
    form.reset();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) setMethod(null);
        setMessage(result.error);
      } else if (result.connected) {
        setMethod(null);
        await refresh();
      } else {
        setMethod(result.method);
      }
    } catch {
      setMessage("Couldn’t confirm login. Refresh to check the session.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="page-heading">
      <h1>Bot Health</h1>
      <button className="icon-button" disabled={loading || busy} title="Refresh health" aria-label="Refresh health" onClick={refresh}>
        <RefreshCw size={18} className={loading ? "spinning" : ""}/>
      </button>
    </div>
    {error && <p role="alert" className="data-error">{error}</p>}
    <div className="health-grid">
      <ServiceCard name="Discord bot" info={bot} online={report ? !!bot?.online : error ? false : undefined}/>
      <ServiceCard name="Website" info={report?.web} online={report ? true : error ? false : undefined}/>
      <section className="health-vrchat">
        <div className="health-heading">
          <VRChatIcon size={24}/><h2>VRChat</h2>
          <Status label={connected ? "Logged in" : bot?.vrchat === "disconnected" ? "Logged out" : !data && loading ? "Checking…" : "Unknown"}
            good={bot && bot.vrchat !== "unknown" ? connected : undefined}/>
        </div>
        <form onSubmit={login}>
          {method && !connected && <label>
            {method === "emailotp" ? "Code sent to the bot’s email" : "Authenticator code"}
            <input type="text" name="code" required pattern="[0-9]{6}" inputMode="numeric" maxLength={6}
              autoComplete="one-time-code" placeholder="6-digit code" disabled={disabled}/>
          </label>}
          <button className="button button-primary" type="submit" disabled={disabled}>
            {busy ? "Checking…" : method && !connected ? "Verify code" : "Log in to VRChat"}
          </button>
          {method && !connected && <button className="button button-ghost" type="button" disabled={busy}
            onClick={() => { setMethod(null); setMessage(""); }}>Cancel</button>}
        </form>
        <p role="status">{!connected && (!canLogin ? "Only admins can log in to VRChat." : message || (bot && !bot.configured ? "VRChat credentials are missing on the bot." : ""))}</p>
      </section>
    </div>
  </>;
}
