"use client";
import { useEffect, useState } from "react";
import { CalendarDays, Clock3, Users, RefreshCw, Gamepad2, Film, Palette, Heart, MessageCircle, Globe2, ExternalLink } from "lucide-react";
import { dayKey, isActiveEvent, isEventOngoing, type CalendarEvent } from "@oasis/shared";
import { DiscordIcon } from "./brand";
import { useCommunityData } from "./use-community-data";

const categories: Record<string, { label: string; icon: typeof Gamepad2; color: string }> = {
  GAMING: { label: "Gaming", icon: Gamepad2, color: "violet" }, SOCIAL: { label: "Social", icon: MessageCircle, color: "mint" },
  CINEMA: { label: "Cinema", icon: Film, color: "rose" }, ART: { label: "Art", icon: Palette, color: "amber" }, WELLNESS: { label: "Wellness", icon: Heart, color: "mint" },
};
const filters = ["All events", "Discord", "VRChat", "Cinema"];

function EventRow({ event, now, zone }: { event: CalendarEvent; now: Date; zone: string }) {
  const category = categories[event.subtype] || categories.SOCIAL; const Icon = category.icon;
  const ongoing = isEventOngoing(event, now);
  const isNew = event.publishedAt && now.getTime() - new Date(event.publishedAt).getTime() >= 0 && now.getTime() - new Date(event.publishedAt).getTime() < 86_400_000;
  const start = new Date(event.startTime);
  return <article className={`event-row ${ongoing ? "event-ongoing" : ""}`}>
    <div className="event-time"><time dateTime={event.startTime}>{start.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: zone })}</time><span>{ongoing ? <span className="live-label"><i/>Live now</span> : event.lengthMinutes ? `${event.lengthMinutes} min` : "Scheduled"}</span></div>
    <span className={`event-icon ${category.color}`}><Icon size={22}/></span>
    <div className="event-detail"><div className="event-title-line"><h3>{event.url ? <a href={event.url} target="_blank" rel="noopener noreferrer">{event.title}<ExternalLink size={14}/></a> : event.title}</h3>{isNew && <span className="new-badge">NEW</span>}</div><div className="event-meta"><span>{event.type === "VRCHAT" ? <Globe2 size={13}/> : <DiscordIcon size={14}/>} {event.type === "VRCHAT" ? "VRChat" : "Discord"}</span><span className="meta-separator">·</span><span>{category.label}</span>{event.activity && <><span className="meta-separator">·</span><span>{event.activity}</span></>}</div></div>
    <span className="capacity" title="Signed up / capacity"><Users size={15}/>{event.signupCount}{event.capacity > 0 ? <span className="capacity-total"> / {event.capacity}</span> : " attending"}</span>
  </article>;
}

export function CalendarView() {
  const { data, error, loading, refresh } = useCommunityData<{ events: CalendarEvent[]; updatedAt: string }>("/api/calendar");
  const [filter, setFilter] = useState("All events"); const [zone, setZone] = useState("UTC"); const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setZone(Intl.DateTimeFormat().resolvedOptions().timeZone); setNow(new Date()); const timer = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(timer); }, []);
  const visible = now ? (data?.events ?? []).filter(event => isActiveEvent(event, now) && (filter === "All events" || (filter === "Cinema" ? event.subtype === "CINEMA" : event.type === filter.toUpperCase()))) : [];
  const ongoing = now ? visible.filter(event => isEventOngoing(event, now)) : [];
  const groups = new Map<string, CalendarEvent[]>();
  if (now) for (const event of visible.filter(event => !isEventOngoing(event, now))) { const key = dayKey(event.startTime, zone); groups.set(key, [...groups.get(key) ?? [], event]); }
  let previousWeek = "";
  return <>
    <div className="page-heading"><div><p className="eyebrow">MAKE TIME FOR YOUR PEOPLE</p><h1>Community calendar<span className="heading-dot">.</span></h1><p>Your next hangout is right here.</p></div><span className="month-label"><CalendarDays size={17}/>{now ? now.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: zone }) : "Calendar"}</span></div>
    <div className="calendar-toolbar"><div className="filter-tabs" role="group" aria-label="Filter events">{filters.map(item => <button key={item} className={filter === item ? "filter-tab selected" : "filter-tab"} aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}</button>)}</div><div className="calendar-tools"><span className="timezone"><Clock3 size={14}/>{zone.replaceAll("_", " ")}</span><button className="icon-button" disabled={loading} onClick={() => void refresh()} title="Refresh calendar" aria-label="Refresh calendar"><RefreshCw size={16} className={loading ? "spinning" : ""}/></button></div></div>
    {error && <div className="data-error" role="alert">{error}<button onClick={() => void refresh()}>Try again</button></div>}
    {loading && !data && <div className="calendar-loading" role="status"><span className="skeleton"/><span className="skeleton"/><span className="skeleton"/><p>Finding your next good moment…</p></div>}
    {data && now && <>
      <div className="agenda-summary"><span>{visible.length} {visible.length === 1 ? "event" : "events"} to look forward to</span><span>Open an event to join in Discord <ExternalLink size={12}/></span></div>
      {ongoing.length > 0 && <section className="day-section"><h2 className="day-label"><span className="live-label"><i/>Happening now</span></h2><div className="event-list">{ongoing.map(event => <EventRow key={event.id} event={event} now={now} zone={zone}/>)}</div></section>}
      {[...groups].map(([key, events]) => {
        const date = new Date(`${key}T12:00:00Z`); const monday = new Date(date); monday.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
        const week = monday.toISOString().slice(0, 10); const showWeek = week !== previousWeek; previousWeek = week;
        return <section className="day-section" key={key}>{showWeek && <div className="week-label">WEEK OF {monday.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).toUpperCase()}<span/></div>}<h2 className="day-label"><span>{date.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" })}</span><time dateTime={key}>{date.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}</time>{key === dayKey(now, zone) && <span className="today-badge">Today</span>}</h2><div className="event-list">{events.map(event => <EventRow key={event.id} event={event} now={now} zone={zone}/>)}</div></section>;
      })}
      {visible.length === 0 && <div className="empty-state"><span className="feature-icon violet"><CalendarDays size={29}/></span><h2>A little room for something good.</h2><p>{filter === "All events" ? "No events are scheduled right now. Check back soon for your next hangout." : `No ${filter} events are scheduled right now. Try another filter.`}</p>{filter !== "All events" && <button className="button button-ghost" onClick={() => setFilter("All events")}>Show all events</button>}</div>}
      <div className="calendar-footnote"><span>Events and signups stay in sync with Discord.</span><span>Updated {new Date(data.updatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: zone })}</span></div>
    </>}
  </>;
}
