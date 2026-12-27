"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, CalendarDays, Tickets, Cookie, Settings, BookOpen, ChevronDown, CalendarPlus, List, LogOut } from "lucide-react";
import { Brand } from "./brand";
import { canHost, type CommunityRole } from "@oasis/shared";

export function MemberHeader({ name, role, avatar }: { name: string; role: CommunityRole; avatar: string | null }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!menu.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return <header className="member-header"><div className="member-header-inner"><Brand/>
    <nav aria-label="Main navigation">
      <Link href="/dashboard" className={pathname === "/dashboard" ? "nav-link active" : "nav-link"} aria-current={pathname === "/dashboard" ? "page" : undefined}><LayoutDashboard size={18}/> Dashboard</Link>
      <Link href="/calendar" className={pathname === "/calendar" ? "nav-link active" : "nav-link"} aria-current={pathname === "/calendar" ? "page" : undefined}><CalendarDays size={18}/> Calendar</Link>
      <Link href="/events/browse" className={pathname === "/events/browse" ? "nav-link active" : "nav-link"} aria-current={pathname === "/events/browse" ? "page" : undefined}><Tickets size={18}/> Events</Link>
      <Link href="/cookies" className={pathname === "/cookies" ? "nav-link active" : "nav-link"} aria-current={pathname === "/cookies" ? "page" : undefined}><Cookie size={18}/> My cookies</Link>
      {canHost(role) && (
        <div className="hosting-menu" ref={menu}
          onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
          onKeyDown={e => { if (e.key === "Escape") { setOpen(false); toggle.current?.focus(); } }}>
          <button ref={toggle} className={pathname === "/events" || (pathname.startsWith("/events/") && pathname !== "/events/browse") || open ? "nav-link active" : "nav-link"}
            aria-expanded={open} aria-controls="hosting-links" onClick={() => setOpen(!open)}>
            <BookOpen size={18}/> Event Hosting <ChevronDown className="menu-arrow" size={15}/>
          </button>
          <div id="hosting-links" hidden={!open} onClick={() => setOpen(false)}>
            <Link href="/events/new"><CalendarPlus size={16}/> Create New Event</Link>
            <Link href="/events"><List size={16}/> My Events</Link>
            <a href="https://docs.virtual-oasis.co.uk/event-hosting/" target="_blank" rel="noopener noreferrer"><BookOpen size={16}/> Guide</a>
          </div>
        </div>
      )}
      <Link href="/settings" className={pathname === "/settings" ? "nav-link active" : "nav-link"} aria-current={pathname === "/settings" ? "page" : undefined}><Settings size={18}/> Settings</Link>
    </nav>
    <div className="account"><span className="avatar">{avatar ? <img src={avatar} alt="" width="38" height="38" referrerPolicy="no-referrer"/> : name.slice(0, 1).toUpperCase()}</span><div className="account-copy"><span className="account-name">{name}</span><span className="role-label">{role}</span></div><form action="/auth/logout" method="post"><button className="icon-button" aria-label="Log out" title="Log out"><LogOut size={17}/></button></form></div>
  </div></header>;
}
