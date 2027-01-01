"use client";
import { openDiscord } from "./discord-link";
import { EventDialog } from "./event-details";
import { LastUpdated } from "./last-updated";
import { EventPages } from "./event-pages";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Clock3, Copy, ExternalLink, Eye, Pencil, RefreshCw, Send, Trash2 } from "lucide-react";
import { DiscordIcon, VRChatIcon } from "./brand";
import { localStarts } from "@/lib/local-time";
import { categories } from "@oasis/shared";
import type { getHostedEvents } from "@/lib/host-events";

type HostedPage = Awaited<ReturnType<typeof getHostedEvents>>;
type HostedEvent = HostedPage["events"][number];

function when(event: HostedEvent, zone: string) {
  return new Date(event.startTime).toLocaleString(undefined, { timeZone: zone,
    weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
}

type Action = "vrchat" | "publish" | "duplicate" | "delete";
const verbs = { vrchat: "Publish to VRChat", publish: "Publish", duplicate: "Duplicate", delete: "Delete" };
const progress = { vrchat: "Publishing to VRChat…", publish: "Publishing…", duplicate: "Duplicating…", delete: "Deleting…" };

export function HostedEvents({ data, allowDelete, updatedAt }: { data: HostedPage; updatedAt: string; allowDelete: boolean }) {
  const { events, published, total, otherCount, page } = data;
  const tab = published ? "Published" : "Drafts";
  const pageUrl = (p: number) => "/events/myevents?tab=" + tab.toLowerCase() + "&page=" + p;
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [action, setAction] = useState<Action>("publish");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [notice, setNotice] = useState("");
  const choices = localStarts(date, time);
  const [now, setNow] = useState(0);
  const [zone, setZone] = useState("");
  const [publishedId, setPublishedId] = useState(0);
  const [details, setDetails] = useState<HostedEvent | null>(null);
  const [selected, setSelected] = useState<HostedEvent | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    setZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    setNow(Date.now());
    const params = new URLSearchParams(location.search);
    setPublishedId(Number(params.get("published")));
    const vrc = Number(params.get("vrchat"));
    if (vrc && events.some(e => e.id === vrc && e.vrcUrl)) setNotice("Event #" + vrc + " published to VRChat.");
    const copy = Number(params.get("copy"));
    const removed = Number(params.get("deleted"));
    if (copy && events.some(e => e.id === copy)) setNotice("Created draft #" + copy + ".");
    if (Number.isSafeInteger(removed) && removed > 0 && !events.some(e => e.id === removed)) {
      setNotice("Deleted event #" + removed + "." + (params.has("warning") ? " Some Discord items could not be removed or refreshed. Check Discord." : ""));
    }
    if (!published && !params.has("tab") && location.hash === "#published") {
      router.replace("/events/myevents?tab=published");
    }
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [events, published, router]);
  const ended = (e: HostedEvent) => Date.parse(e.startTime) + (e.lengthMinutes || 0) * 60000 <= now;

  function open(event: HostedEvent, operation: Action) {
    requestId.current = crypto.randomUUID();
    setSelected(event);
    setAction(operation);
    setError("");
    setDate("");
    setTime("");
  }
  useEffect(() => {
    if (selected) dialog.current?.showModal();
  }, [selected]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected || busy) return;
    const form = new FormData(e.currentTarget);
    form.set("version", selected.version);
    if (action === "delete") form.set("confirmDelete", String(selected.id));
    if (action === "duplicate" && (date || time)) {
      if (!choices.length) return setError("Choose a valid local date and time.");
      if (choices.length === 1) form.set("newStart", choices[0].toISOString());
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/events/" + selected.id + "/" + action, {
        method: "POST", body: form, headers: { "x-request-id": requestId.current },
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Refresh My Events before retrying."); return; }
      if (action === "vrchat") window.location.replace(pageUrl(page) + "&vrchat=" + selected.id);
      else if (action === "duplicate") window.location.replace("/events/myevents?copy=" + result.id + "#drafts");
      else if (action === "delete") window.location.replace(pageUrl(page) + "&deleted=" + selected.id +
        (result.cleanupFailed?.length ? "&warning=1" : ""));
      else window.location.replace("/events/myevents?published=" + selected.id + "#published");
    } catch { setError(action === "vrchat" ? "Check the VRChat calendar before retrying." : "Couldn’t confirm the change. Check My Events and Discord before retrying."); }
    finally { setBusy(false); }
  }

  return <>
    <div className="page-heading hosted-heading"><h1>My Events</h1>
      <a className="button button-primary" href="/events/new"><CalendarPlus size={17}/>Create New Event</a>
    </div>
    {notice && <p role="status" className="notice">{notice}</p>}
    {publishedId > 0 && published && events.some(e => e.id === publishedId) && <p role="status" className="notice">Event #{publishedId} published.</p>}
    <div className="calendar-toolbar">
      <div className="hosted-controls">
        <button type="button" className="icon-button" title="Refresh My Events" aria-label="Refresh My Events"
          disabled={refreshing || busy} onClick={() => startRefresh(() => router.refresh())}>
          <RefreshCw size={16} className={refreshing ? "spinning" : ""}/>
        </button>
        <div className="filter-tabs" role="group" aria-label="Event status">
          {["Drafts", "Published"].map(label =>
            <button key={label} className={tab === label ? "filter-tab selected" : "filter-tab"} aria-pressed={tab === label}
              onClick={() => router.push("/events/myevents?tab=" + label.toLowerCase())}>
              {label} ({tab === label ? total : otherCount})
            </button>)}
        </div>
      </div>
      <span className="timezone"><Clock3 size={14}/>{zone.replaceAll("_", " ")}</span>
    </div>
    <EventPages page={page} total={total} href={pageUrl}/>
    {!events.length && <div className="empty-state"><h2>{tab === "Drafts" ? "No drafts" : "No published events"}</h2>
      <p>{tab === "Drafts" ? "Drafts you create here or in Discord will appear here." : "Your events will appear here once you publish them."}</p></div>}
    <div className="hosted-list">{events.map(event => {
      const expired = Date.parse(event.startTime) <= now;
      return <article className="hosted-event" key={event.id}>
        <div>
          <span className="hosted-meta">#{event.id} · {event.type === "VRCHAT" ? "VRChat" : "Discord"} · {categories[event.subtype]}
            {event.published && <> · {event.signups}{event.capacity ? " / " + event.capacity : ""} signed up</>}</span>
          <h2>{event.title}</h2>
          <time dateTime={event.startTime}>{zone ? when(event, zone) : "Loading local time…"}</time>
          {event.lengthMinutes ? <span> · {event.lengthMinutes} min</span> : null}
          {!event.published && expired && <p className="past-warning">Choose a future start time before publishing.</p>}
          {event.published && ended(event) && <span> · Ended</span>}
        </div>
        <div className="hosted-actions">
          <div className="hosted-links">
            {event.url && <a href={event.url} onClick={openDiscord} target="_blank" rel="noopener noreferrer" className="discord-thread-link"><DiscordIcon size={16}/> Discord <ExternalLink size={13}/></a>}
            {event.vrcUrl && <a href={event.vrcUrl} target="_blank" rel="noopener noreferrer" className="discord-thread-link"><VRChatIcon size={16}/> VRChat <ExternalLink size={13}/></a>}
          </div>
          <div className="hosted-buttons">
            <button type="button" className="button button-ghost" aria-haspopup="dialog" onClick={() => setDetails(event)}>
              <Eye size={15}/> {event.published ? "Details" : "Preview"}
            </button>
            <a className="button button-ghost" href={"/events/" + event.id + "/edit"} aria-label={"Edit " + event.title}><Pencil size={15}/> Edit</a>
            <button className="button button-ghost" onClick={() => open(event, "duplicate")}><Copy size={15}/> Duplicate</button>
            {!event.published && <button className="button button-primary" disabled={expired || !now} onClick={() => open(event, "publish")}><Send size={15}/> Publish</button>}
            {event.published && event.type === "VRCHAT" && now > 0 && !expired &&
              <button className="button button-primary" onClick={() => open(event, "vrchat")}>
                <VRChatIcon size={17}/>{event.vrcUrl ? "Update on VRChat" : "Publish to VRChat"}
              </button>}
            {allowDelete && <button className="button delete-button" onClick={() => open(event, "delete")}><Trash2 size={15}/> Delete</button>}
          </div>
        </div>
      </article>;
    })}</div>
    <EventPages page={page} total={total} href={pageUrl}/>
    <LastUpdated updatedAt={updatedAt} zone={zone}/>
    {details && <EventDialog event={details} zone={zone} preview={!details.published}
      close={() => setDetails(null)} refresh={async () => router.refresh()}/>}
    <dialog className="publish-dialog" ref={dialog} aria-labelledby="event-action-title"
      onClose={() => setSelected(null)} onCancel={e => { if (busy) e.preventDefault(); }}>
      {selected && <form onSubmit={submit}>
        <h2 id="event-action-title">{action === "vrchat" && selected.vrcUrl ? "Update on VRChat" : verbs[action]} “{selected.title}”?</h2>
        <p>#{selected.id} · {when(selected, zone)}</p>
        {action === "publish" && <p>This will post the event in Discord, mention the configured roles and open signups. It will also appear on the community calendar.</p>}
        {action === "vrchat" && <p>{selected.vrcUrl
          ? "This updates the existing VRChat group calendar entry with the saved event details and poster."
          : "This adds the event and its poster to the VRChat group calendar."} Discord signups stay unchanged.</p>}
        {action === "vrchat" && <p>We’ll resize your poster as needed, keeping its original proportions. VRChat may crop it to fit a different aspect ratio.</p>}
        {action === "delete" && <p>{selected.published
          ? "This permanently deletes the event, signups, Discord announcement, related replies, and both the draft and published threads."
          : "This permanently deletes the draft and its Discord thread, including all messages."} This cannot be undone.</p>}
        {action === "duplicate" && <div className="event-form copy-fields" onChange={() => { setError(""); requestId.current = crypto.randomUUID(); }}>
          <p>The copy is an unpublished draft without signups or cohosts. Leave fields blank to keep the original title and time.</p>
          <label>New title<input name="newTitle" placeholder={selected.title} maxLength={90}/></label>
          <label>New date<input type="date" value={date} required={!!time} onChange={e => setDate(e.target.value)}/></label>
          <label>New start time · {zone.replaceAll("_", " ")}<input type="time" value={time} required={!!date} onChange={e => setTime(e.target.value)}/></label>
          {choices.length > 1 && <label>Choose which local time<select key={date + time} name="newStart" required defaultValue="">
            <option value="">Select…</option>{choices.map(d => <option key={+d} value={d.toISOString()}>{d.toLocaleTimeString(undefined, { timeZoneName: "short" })} ({d.toISOString().slice(11,16)} UTC)</option>)}
          </select></label>}
        </div>}
        {error && <p role="alert">{error}</p>}
        <div className="draft-actions">
          <button type="button" className="button button-ghost" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
          {error && action !== "duplicate" ? <a className="button button-primary" href={pageUrl(page)}>Refresh My Events</a> :
            <button type="submit" className={action === "delete" ? "button confirm-delete" : "button button-primary"} disabled={busy}>
              {busy ? progress[action] : action === "vrchat" ? (selected.vrcUrl ? "Update on VRChat" : "Publish to VRChat") : action === "duplicate" ? "Create draft" : action === "delete" ? "Delete permanently" : "Publish event"}
            </button>}
        </div>
      </form>}
    </dialog>
  </>;
}
