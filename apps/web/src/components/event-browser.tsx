"use client";
import { openDiscord } from "./discord-link";
import { PlatformRestriction } from "./platform-icons";
import { AvatarRank } from "./avatar-rank";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Clock3, RefreshCw, Users } from "lucide-react";
import { eventFilters, isActiveEvent, isEventOngoing, type BrowseEvent, type EventPage } from "@oasis/shared";
import { EventPages } from "./event-pages";
import { useCommunityData } from "./use-community-data";
import { DiscordIcon, VRChatIcon } from "./brand";
import { categories, participationLabels } from "./event-categories";
import { EventDialog, updateAttendance } from "./event-details";
import { EventDescription } from "./event-description";
import { LastUpdated } from "./last-updated";

function browseUrl(filter: string, upcoming: boolean, page = 1) {
  return "/events?filter=" + filter + "&page=" + page + (upcoming ? "&upcoming=1" : "");
}

function Pagination({ page, total, filter, upcoming }: { upcoming: boolean; page: number; total: number; filter: string }) {
  return <EventPages page={page} total={total} href={p => browseUrl(filter, upcoming, p)}/>;
}

function EventCard({ event, zone, now, refresh }: {
  event: BrowseEvent; zone: string; now: Date; refresh: () => Promise<void>;
}) {
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const category = categories[event.subtype] ?? categories.SOCIAL;
  const Icon = category.icon;
  const active = isActiveEvent(event, now);
  const hosting = event.participation === "host" || event.participation === "cohost";
  const joined = event.participation === "signup";
  const full = event.capacity > 0 && event.signupCount >= event.capacity;
  const poster = event.imageUrl && event.imageUrl !== failedImage ? event.imageUrl : null;

  async function respond() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await updateAttendance(event, joined ? "withdraw" : "join");
      const waiting = result.capacity && result.position && result.position > result.capacity;
      setNotice([joined ? "You’ve signed off." : waiting ? "You’re on the waiting list." : "You’re signed up.", result.warning].filter(Boolean).join(" "));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refresh to check your signup.");
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  return <article className={active ? "browse-card" : "browse-card expired"}>
    {opened && <EventDialog event={event} zone={zone} close={() => setOpened(false)} refresh={refresh}/>}
    <div className="browse-content">
      {poster && <img className="browse-poster" loading="lazy" decoding="async" referrerPolicy="no-referrer"
        src={poster} alt={event.title + " poster"} onError={() => setFailedImage(poster)}/>}
      <div className="browse-copy">
        <div className="browse-heading">
          <span className={"event-icon " + category.color}><Icon size={22}/></span>
          <div>
            <div className="browse-meta">
              {event.type === "VRCHAT" ? <><VRChatIcon size={16}/> VRChat<PlatformRestriction platforms={event.platforms}/><AvatarRank value={event.requirements}/></> : <><DiscordIcon size={16}/> Discord</>}
              <span>·</span>{category.label}{event.activity && <span>· {event.activity}</span>}
              {event.participation && <span className={"participation-badge " + event.participation}>{participationLabels[event.participation]}</span>}
            </div>
            <h2>{event.title}</h2>
            {event.host && <div className="browse-meta">Hosted by {event.host}</div>}
          </div>
        </div>
        <div className="browse-date">
          <time dateTime={event.startTime}>{new Date(event.startTime).toLocaleString("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: zone })}</time>
          {!!event.lengthMinutes && <span>· {event.lengthMinutes} min</span>}
          {!active ? <span className="browse-ended">Ended</span> : isEventOngoing(event, now) && <span className="live-label"><i/>Live now</span>}
        </div>
        {event.description && <EventDescription text={event.description}/>}
        {!event.accessible && <p className="browse-ended">Discord event details unavailable.</p>}
      </div>
    </div>
    <div className="browse-actions">
      <span className="browse-count"><Users size={16}/>{event.signupCount}{event.capacity > 0 ? " / " + event.capacity + " places" : " signed up"}</span>
      {event.vrcUrl && <a className="button button-ghost browse-service" href={event.vrcUrl} target="_blank" rel="noopener noreferrer"
        aria-label={"Open " + event.title + " in VRChat"} title="Open in VRChat"><VRChatIcon size={20}/></a>}
      {event.url && <a className="button button-ghost browse-service" href={event.url} onClick={openDiscord} target="_blank" rel="noopener noreferrer"
        aria-label={"Open " + event.title + " in Discord"} title="Open in Discord"><DiscordIcon size={20}/></a>}
      {event.accessible && <>
        <button className="button button-ghost" aria-haspopup="dialog" disabled={busy} onClick={() => { setNotice(""); setError(""); setOpened(true); }}>View details</button>
        {active && !hosting && <button className={"button " + (joined ? "event-withdraw" : full ? "button-primary" : "event-signup")} disabled={busy} onClick={respond}>
          {busy ? "Saving…" : joined ? "Sign off" : full ? "Join waiting list" : "Sign up"}
        </button>}
      </>}
    </div>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </article>;
}

export function EventBrowser() {
  const query = useSearchParams();
  const filter = eventFilters.find(item => item.toLowerCase() === query.get("filter")) ?? "All events";
  const key = filter === "All events" ? "all" : filter.toLowerCase();
  const upcoming = query.get("upcoming") === "1";
  const page = query.get("page") ?? "1";
  const endpoint = "/api/events/browse?filter=" + key + (upcoming ? "&upcoming=1" : "") + "&page=" + (/^[1-9]\d{0,8}$/.test(page) ? page : "1");
  return <EventResults key={endpoint} endpoint={endpoint} filter={key} upcoming={upcoming}/>;
}

function EventResults({ endpoint, filter, upcoming }: { upcoming: boolean; endpoint: string; filter: string }) {
  const router = useRouter();
  const { data, loading, error, refresh } = useCommunityData<EventPage>(endpoint);
  const [zone, setZone] = useState("");
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  return <>
    <div className="page-heading"><h1>Events</h1></div>
    <div className="calendar-toolbar browse-toolbar">
      <nav className="filter-tabs" aria-label="Filter events">
        {eventFilters.map(item => {
          const key = item === "All events" ? "all" : item.toLowerCase();
          return <Link key={item} className={"filter-tab" + (filter === key ? " selected" : "")}
            aria-current={filter === key ? "page" : undefined} href={browseUrl(key, upcoming)}>{item}</Link>;
        })}
      </nav>
      <button type="button" className="browse-upcoming" role="switch" aria-checked={!upcoming} onClick={() => router.push(browseUrl(filter, !upcoming))}>
        <span aria-hidden="true"/>Show Expired
      </button>
      <div className="calendar-tools"><span className="timezone"><Clock3 size={14}/>{zone.replaceAll("_", " ")}</span></div>
    </div>
    {error && <div className="data-error" role="alert">{error}<button onClick={refresh}>Try again</button></div>}
    {loading && !data && <div className="calendar-loading" role="status"><span className="skeleton"/>Loading events…</div>}
    {data && now && <>
      <div className="agenda-summary browse-summary">
        <div className="event-count">
          <button className="icon-button" disabled={loading} onClick={refresh} title="Refresh events" aria-label="Refresh events"><RefreshCw size={16} className={loading ? "spinning" : ""}/></button>
          <span>{data.total} {data.total === 1 ? "event" : "events"} · Newest first</span>
        </div>
        <Pagination page={data.page} total={data.total} filter={filter} upcoming={upcoming}/>
      </div>
      {data.events.map(event => <EventCard key={event.id} event={event} zone={zone} now={now} refresh={refresh}/>)}
      {!data.total && <div className="empty-state"><h2>No events</h2>
        {(upcoming || filter !== "all") && <Link className="button button-ghost" href="/events">Show all events</Link>}
      </div>}
      <Pagination page={data.page} total={data.total} filter={filter} upcoming={upcoming}/>
      <LastUpdated updatedAt={data.updatedAt} zone={zone}/>
    </>}
  </>;
}
