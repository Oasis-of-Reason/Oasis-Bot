"use client";
import { openDiscord } from "./discord-link";
import { PlatformIcons } from "./platform-icons";
import { AvatarRank } from "./avatar-rank";
import { useEffect, useRef, useState } from "react";
import { CalendarDays, X } from "lucide-react";
import { isActiveEvent, type CalendarEvent, type EventDetails } from "@oasis/shared";
import { DiscordIcon, VRChatIcon } from "./brand";
import { EventDescription } from "./event-description";

function calendarUrl(event: EventDetails) {
  const start = Date.parse(event.startTime);
  const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(".000", "");
  const dates = stamp(start) + "/" + stamp(start + (event.lengthMinutes ?? 0) * 60000);
  return "https://calendar.google.com/calendar/render?" + new URLSearchParams({
    action: "TEMPLATE", text: event.title, dates, details: event.url ?? "",
  });
}

export async function updateAttendance(event: Pick<CalendarEvent, "id" | "startTime" | "lengthMinutes">, action: "join" | "withdraw"): Promise<EventDetails> {
  if (!isActiveEvent(event)) throw new Error("This event has ended.");
  const response = await fetch("/api/calendar/" + event.id + "?action=" + action, { method: "POST" });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Reopen the event to check your status.");
  return result;
}

export function EventDialog({ event, zone, close, refresh, preview = false }: {
  event: Pick<CalendarEvent, "id" | "title" | "type" | "subtype" | "startTime" | "lengthMinutes" | "url" | "vrcUrl">;
  preview?: boolean; zone: string; close: () => void; refresh: () => Promise<void>;
}) {
  const [data, setData] = useState<EventDetails | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const endpoint = "/api/calendar/" + event.id + (preview ? "?preview=1" : "");

  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { cache: "no-store", signal: controller.signal }).then(async response => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Event unavailable.");
      setData(result);
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [endpoint]);

  async function respond(action: "join" | "withdraw") {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      setData(await updateAttendance(current, action));
      if (action === "withdraw") setMessage("You’ve signed off from this event.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reopen the event to check your status.");
    } finally {
      setBusy(false);
      void refresh();
    }
  }

  const current = data ?? event;
  const active = isActiveEvent(current);
  const waiting = !!data?.capacity && !!data.position && data.position > data.capacity;
  const full = !!data?.capacity && data.signupCount >= data.capacity;
  const status = !active ? "This event has ended." : data?.hosting ? "You’re hosting this event." : waiting ? "You’re #" + (data.position! - data.capacity) + " on the waiting list."
    : data?.position ? "You’re signed up." : message || (full ? "This event is full. You can join the waiting list." : "");
  return <EventSheet preview={preview} current={current} zone={zone} close={close} footer={<>
      {error ? <p role="alert">{error}</p> : !preview && <div role="status">{status}{data?.warning && <p>{data.warning}</p>}</div>}
      <div className="draft-actions">
        {current.vrcUrl && <a className="button button-ghost" href={current.vrcUrl} target="_blank" rel="noopener noreferrer"><VRChatIcon size={17}/>Open in VRChat</a>}
        {current.url && <a className="button button-ghost" href={current.url} onClick={openDiscord} target="_blank" rel="noopener noreferrer"><DiscordIcon size={17}/>Open in Discord</a>}
        {!preview && active && data && !data.hosting && !error && <button disabled={busy} className={"button " + (data.position ? "event-withdraw" : full ? "button-primary" : "event-signup")}
          onClick={() => void respond(data.position ? "withdraw" : "join")}>
          {busy ? "Saving…" : data.position ? "Sign off" : full ? "Join waiting list" : "Sign up"}
        </button>}
      </div>
    </>}>
      {!data && !error && <p role="status">Loading event details…</p>}
      {data && <>
        {data.imageUrl?.startsWith("https://cdn.discordapp.com/") && <img className="event-poster" src={data.imageUrl} alt="Event poster" onError={e => { e.currentTarget.hidden = true; }}/>}
        <EventContent data={data}/>
        {!preview && <>
          <h3>Attending · {data.attendees.length}{data.capacity ? " / " + data.capacity : " · Unlimited"}</h3>
          <p>{data.attendees.join(", ") || "No sign-ups yet."}</p>
          {!!data.waiting.length && <><h3>Waiting list · {data.waiting.length}</h3><ol>{data.waiting.map((name, i) => <li key={i}>{name}</li>)}</ol></>}
          {!!data.lengthMinutes && <a className="event-google" target="_blank" rel="noopener noreferrer" href={calendarUrl(data)}><CalendarDays size={15}/>Add to Google Calendar</a>}
        </>}
      </>}
  </EventSheet>;
}

export function EventSheet({ current, zone, close, footer, children, preview }: {
  current: Pick<CalendarEvent, "title" | "type" | "subtype" | "startTime" | "lengthMinutes">;
  zone: string; close: () => void; footer: React.ReactNode; children: React.ReactNode; preview?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="event-sheet" aria-labelledby="event-heading" onClose={close}>
    <header>
      <div>
        <div className="event-kind">{preview && "Preview"}{preview && current.type && " · "}{current.type && (current.type === "VRCHAT" ? <><VRChatIcon size={17}/>VRChat</> : <><DiscordIcon size={17}/>Discord</>)}{current.subtype && " · " + current.subtype.toLowerCase()}</div>
        <h2 id="event-heading">{current.title}</h2>
      </div>
      <button type="button" className="icon-button" aria-label="Close event" onClick={() => dialog.current?.close()}><X size={20}/></button>
    </header>
    <div className="event-body">
      {current.startTime ? <time dateTime={current.startTime}>{new Date(current.startTime).toLocaleString("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: zone })}</time> : "Start time not set"}
      {!!current.lengthMinutes && <p className="event-zone">{current.lengthMinutes} minutes</p>}

      {children}
    </div>
    <footer>{footer}</footer>
  </dialog>;
}

export function EventContent({ data }: {
  data: Pick<EventDetails, "description" | "host" | "cohosts" | "activity" | "scope" | "type" | "platforms" | "requirements" | "community" | "communityLink">;
}) {
  const communityUrl = data?.communityLink && /^https:\/\//i.test(data.communityLink) ? data.communityLink : null;

  return <>
    {data.description && <EventDescription text={data.description}/>}
    <dl>
      <div><dt>Host</dt><dd>{data.host}</dd></div>
      {!!data.cohosts.length && <div><dt>Co-hosts</dt><dd>{data.cohosts.join(", ")}</dd></div>}
      {data.activity && <div><dt>Activity</dt><dd>{data.activity}</dd></div>}
      {data.scope && <div><dt>Instance</dt><dd>{data.scope === "Group" ? "Group only" : data.scope}</dd></div>}
      {data.type === "VRCHAT" && !!data.platforms.length && <div><dt>Platforms</dt><dd className="platform-list"><PlatformIcons platforms={data.platforms} labels/></dd></div>}
      {data.requirements && <div><dt>Requirements</dt><dd className="rank-detail">{data.type === "VRCHAT" && <AvatarRank value={data.requirements} decorative/>}{data.requirements}</dd></div>}
      {(data.community || communityUrl) && <div><dt>Community</dt><dd>{communityUrl ? <a href={communityUrl} onClick={openDiscord} target="_blank" rel="noopener noreferrer">
        {/^https:\/\/(www\.)?vrchat\.com\//i.test(communityUrl) && <VRChatIcon size={16}/>}
        {/^https:\/\/(www\.)?discord\.(gg|com)\//i.test(communityUrl) && <DiscordIcon size={16}/>}
        {data.community || communityUrl}</a> : data.community}</dd></div>}
    </dl>
  </>;
}
