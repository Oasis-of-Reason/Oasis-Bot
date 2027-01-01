"use client";
import { openDiscord } from "./discord-link";
import { AvatarRank } from "./avatar-rank";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { CalendarDays, Clock3, ExternalLink, Eye, ImagePlus, SlidersHorizontal } from "lucide-react";
import { EventSheet, EventContent } from "./event-details";
import { avatarRanks, categories, dayKey, instances, parseDraft, posterLimit } from "@oasis/shared";
import type { getEditableEvent } from "@/lib/host-events";
import { DiscordIcon } from "./brand";
import { CohostPicker } from "./cohost-picker";
import { localStarts } from "@/lib/local-time";

function Options({ items }: { items: Record<string, string> }) {
  return <><option value="">Select…</option>{Object.entries(items).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</>;
}

function display(date: Date) {
  return date.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
}

function PosterPreview({ file }: { file: File }) {
  const [src, setSrc] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (file.size > posterLimit || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
      setFailed(true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setSrc(String(reader.result));
    reader.onerror = () => setFailed(true);
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);
  if (failed) return <p role="alert">Unable to preview poster. Choose a PNG, JPEG, WebP or GIF up to 8 MB.</p>;
  return src ? <img className="event-poster" src={src} alt="Event poster" onError={() => setFailed(true)}/> : null;
}

export function EventForm({ initial, host }: { initial?: Awaited<ReturnType<typeof getEditableEvent>>; host?: string }) {
  const [preview, setPreview] = useState<FormData | null>(null);
  const [cohosts, setCohosts] = useState<string[]>([]);
  const poster = preview?.get("poster");
  const capacity = preview?.get("capacityCap");
  const closePreview = () => setPreview(null);
  const [zone, setZone] = useState("");
  const [type, setType] = useState<string>(initial?.type ?? "");
  const [rank, setRank] = useState(initial?.requirements || "verypoor");
  const [description, setDescription] = useState(() => (initial?.description ?? "").replace(/\r\n?/g, "\n"));
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [choice, setChoice] = useState("");
  const [length, setLength] = useState(String(initial?.lengthMinutes ?? (initial ? 0 : 60)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const posterInput = useRef<HTMLInputElement>(null);
  const [posterSize, setPosterSize] = useState<number | null>(null);
  const oversized = posterSize !== null && posterSize > posterLimit;
  const [created, setCreated] = useState<{ id: number; url: string } | null>(null);
  const requestId = useRef("");
  useEffect(() => {
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
    setZone(local);
    if (!initial) return;
    const date = new Date(initial.startTime);
    setDay(dayKey(date, local));
    setTime(date.toTimeString().slice(0, 5));
    date.setUTCSeconds(0, 0);
    setChoice(date.toISOString());
  }, [initial]);
  const starts = localStarts(day, time);
  const start = starts.length === 1 ? starts[0] : starts.find(d => d.toISOString() === choice);
  const end = start && Number(length) > 0 && Number(length) <= 43200 ? new Date(+start + Number(length) * 60000) : null;

  const unchangedTime = initial && start && Math.floor(+start / 60000) === Math.floor(Date.parse(initial.startTime) / 60000);
  const back = initial?.published ? "/events/myevents?tab=published" : "/events/myevents";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (!start || (!unchangedTime && +start <= Date.now())) return setError("Choose a valid start time in the future.");
    const form = new FormData(event.currentTarget);
    form.set("startTime", unchangedTime ? initial.startTime : start.toISOString());
    if (initial) form.set("version", initial.updatedAt);
    const file = form.get("poster");
    if (file instanceof File && file.size > posterLimit) return setError("Choose a poster of 8 MB or less.");
    try { parseDraft(form, initial?.startTime); } catch (e) { return setError(e instanceof Error ? e.message : "Check your event details."); }
    setBusy(true);
    try {
      requestId.current ||= crypto.randomUUID();
      const response = await fetch(initial ? "/api/events/" + initial.id + "/edit" : "/api/drafts", { method: "POST", headers: { "x-request-id": requestId.current }, body: form });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Couldn’t create this draft."); return; }
      setCreated(result);
      window.scrollTo(0, 0);
    } catch { setError("Couldn’t confirm the draft. Check Discord before retrying."); }
    finally { setBusy(false); }
  }

  if (created) return <section className="draft-result" role="status">
    <h1>{initial ? (initial.published ? "Event updated" : "Draft saved") : "Draft #" + created.id + " created"}</h1>
    <p>{initial?.published ? "Your changes are live on the calendar and in Discord." : "You can review and publish your draft in My Events."}</p>
    <div className="draft-result-actions">
      <a className="button button-primary" href={back}>My Events</a>
      <a className="button button-ghost" href={created.url} onClick={openDiscord} target="_blank" rel="noopener noreferrer"><DiscordIcon size={18}/> Open in Discord <ExternalLink size={16}/></a>
      <a className="button button-ghost" href="/events/new">Create another event</a>
    </div>
  </section>;

  return <>
    <div className="page-heading"><div><h1>{initial ? (initial.published ? "Edit published event" : "Edit draft") : "Create New Event"}</h1><p>{initial?.published ? "Saving updates the live event in Discord and on the calendar." : "Save a draft, then publish it from My Events or Discord."}</p></div></div>
    <form className="event-form" onSubmit={submit} onChange={() => setError("")}>
      <fieldset disabled={busy}>
        <legend><SlidersHorizontal size={19}/> Event details</legend>
        <div className="event-fields">
          <label className="wide">Event title<input name="title" defaultValue={initial?.title ?? ""} maxLength={90} required/></label>
          <label>Game, world or movie<input name="activity" defaultValue={initial?.activity ?? ""} maxLength={50} required/></label>
          <label>Maximum capacity<input type="number" name="capacityCap" defaultValue={initial?.capacityCap ?? ""} min="0" max="43200" required/><small>Include hosts and cohosts. Enter 0 for unlimited.</small></label>
          <label>Event type<select name="type" value={type} required onChange={e => setType(e.target.value)}><Options items={{ DISCORD: "Discord", VRCHAT: "VRChat" }}/></select></label>
          <label>Event subtype<select name="subtype" defaultValue={initial?.subtype ?? ""} required><Options items={categories}/></select></label>
          {type === "VRCHAT" && <>
            <div className="wide platform-options">
              <input type="hidden" name="platforms" value="PCVR"/>
              <label>
                <input type="checkbox" name="platforms" value="Android" defaultChecked={initial?.type !== "VRCHAT" || initial.platforms.includes("Android")}/>
                <img src="/images/platform-android.png" width={18} height={18} alt=""/>Android Compatible
              </label>
            </div>
            <label>Avatar performance
              <span className="rank-select">
                <AvatarRank value={rank} decorative/>
                <select name="requirements" value={rank} onChange={e => setRank(e.target.value)} required><Options items={avatarRanks}/></select>
              </span>
            </label>
            <label>Instance type<select name="scope" defaultValue={initial?.scope || "Group"} required><Options items={instances}/></select></label>
          </>}
          <div className="wide description-field">
            <label>Description
              <textarea name="description" value={description} onChange={e => setDescription(e.target.value)}
                rows={5} maxLength={4000} aria-describedby="description-count" required/>
            </label>
            <small id="description-count">{description.length} / 4000</small>
          </div>
        </div>
      </fieldset>
      <fieldset disabled={busy}>
        <legend><CalendarDays size={19}/> Date and time</legend>
        <div className="event-fields timing-fields">
          <label>Start date<input type="date" required min={zone && !initial ? dayKey(new Date(), zone) : undefined} value={day} onChange={e => { setDay(e.target.value); setChoice(""); }} onClick={e => e.currentTarget.showPicker?.()}/></label>
          <label>Start time<input type="time" required value={time} onChange={e => { setTime(e.target.value); setChoice(""); }}/></label>
          <label>Length in minutes<input type="number" name="lengthMinutes" min="0" max="43200" required value={length} onChange={e => setLength(e.target.value)}/></label>
          {starts.length > 1 && <label className="wide">The clocks go back on this date. Choose a start time.
            <select required value={choice} onChange={e => setChoice(e.target.value)}><option value="">Select…</option>
              {starts.map(d => <option key={+d} value={d.toISOString()}>{display(d)} ({d.toISOString().slice(11,16)} UTC)</option>)}
            </select></label>}
          <div className="wide local-preview" aria-live="polite">
            <Clock3 size={17}/><div>{zone && (initial
              ? <strong>Your timezone · {zone.replaceAll("_", " ")}</strong>
              : "Use your own local time")}
              {day && time && !starts.length && <p>This local time doesn’t exist because the clocks change. Choose another time.</p>}
              {start && <p>Starts {display(start)}{end && <><br/>Ends {display(end)}</>}</p>}
            </div>
          </div>
        </div>
      </fieldset>
      <fieldset disabled={busy}>
        <legend><ImagePlus size={19}/> Poster <small>Optional</small></legend>
        <label htmlFor="poster">Upload an image</label>
        <div className="poster-controls">
          <input id="poster" ref={posterInput} name="poster" type="file" accept="image/png,image/jpeg,image/webp,image/gif"
            aria-invalid={oversized} aria-describedby={oversized ? "poster-size-error" : "poster-hint"}
            onChange={e => setPosterSize(e.currentTarget.files?.[0]?.size ?? null)}/>
          <button type="button" className="button button-ghost" disabled={posterSize === null} onClick={() => {
            if (posterInput.current) posterInput.current.value = "";
            setPosterSize(null);
          }}>Clear</button>
        </div>
        <small id="poster-hint">PNG, JPEG, WebP or GIF up to 8 MB.{initial && " Leave blank to keep the current poster."}</small>
        {oversized && <p id="poster-size-error" role="alert" className="past-warning">
          This image is too large ({Math.ceil(posterSize * 100 / 1048576) / 100} MB). Choose an image of 8 MB or less.
        </p>}
      </fieldset>
      <CohostPicker initial={initial} busy={busy} onSelection={initial ? undefined : setCohosts}/>
      {error && <p className="data-error" role="alert">{error}</p>}
      <div className="draft-actions"><button type="submit" className="button button-primary" disabled={busy || oversized}>{busy ? "Saving…" : initial ? (initial.published ? "Update published event" : "Save draft") : "Create draft"}</button>
        {!initial && <button type="button" className="button button-ghost" disabled={busy || oversized} aria-haspopup="dialog"
          onClick={event => setPreview(new FormData(event.currentTarget.form!))}><Eye size={17}/>Preview</button>}
        {!busy && <a className="button button-ghost" href={initial ? back : "/dashboard"}>Cancel</a>}</div>
    </form>
    {preview && <EventSheet preview zone={zone} close={closePreview} current={{
      title: String(preview.get("title")).trim() || "Untitled event", type, subtype: String(preview.get("subtype")),
      startTime: start?.toISOString() ?? "", lengthMinutes: Number(length) || null,
    }} footer={<div className="draft-actions"><button type="button" className="button button-ghost" onClick={closePreview}>Back to editing</button></div>}>
      {poster instanceof File && poster.size > 0 && <PosterPreview file={poster}/>}
      <EventContent data={{
        type, description, host: host || "You", cohosts, activity: String(preview.get("activity")).trim(),
        scope: preview.get("scope")?.toString() ?? null, platforms: preview.getAll("platforms").map(String),
        requirements: type === "VRCHAT" ? avatarRanks[rank as keyof typeof avatarRanks] : null,
        community: null, communityLink: null,
      }}/>
      {capacity && <h3>Capacity · {Number(capacity) || "Unlimited"}</h3>}
    </EventSheet>}
  </>;
}
