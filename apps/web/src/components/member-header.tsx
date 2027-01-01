"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Shield, LayoutDashboard, CalendarDays, Tickets, Crown, Cookie, Settings, BookOpen, ChevronDown, CalendarPlus, List, LogOut } from "lucide-react";
import { Brand } from "./brand";
import { canHost, canViewTeam, type CommunityRole } from "@oasis/shared";
import { usePremium } from "./use-premium";

function PremiumCrown({ expires }: { expires: number }) {
  return usePremium(expires) ? <Crown className="premium-crown" size={18} fill="currentColor" role="img" aria-label="Oasis Premium"/> : null;
}

function NavMenu({ id, active, label, children }: { id: string; active: boolean; label: ReactNode; children: ReactNode }) {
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
  return <div className={id === "hosting-links" ? "nav-menu hosting-menu" : "nav-menu"} ref={menu}
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
    onKeyDown={e => { if (e.key === "Escape") { setOpen(false); toggle.current?.focus(); } }}>
    <button ref={toggle} className={active || open ? "nav-link active" : "nav-link"}
      aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      {label} <ChevronDown className="menu-arrow" size={15}/>
    </button>
    <div id={id} className="nav-menu-links" hidden={!open} onClick={() => setOpen(false)}>
      {children}
    </div>
  </div>;
}

export function MemberHeader({ name, role, avatar, expires }: { expires: number; name: string; role: CommunityRole; avatar: string | null }) {
  const pathname = usePathname();
  return <header className="member-header"><div className="member-header-inner"><Brand/>
    <nav aria-label="Main navigation">
      <Link href="/dashboard" className={pathname === "/dashboard" ? "nav-link active" : "nav-link"} aria-current={pathname === "/dashboard" ? "page" : undefined}><LayoutDashboard size={18}/> Dashboard</Link>
      <Link href="/calendar" className={pathname === "/calendar" ? "nav-link active" : "nav-link"} aria-current={pathname === "/calendar" ? "page" : undefined}><CalendarDays size={18}/> Calendar</Link>
      <Link href="/events" className={pathname === "/events" ? "nav-link active" : "nav-link"} aria-current={pathname === "/events" ? "page" : undefined}><Tickets size={18}/> Events</Link>
      <NavMenu id="extra-links" active={pathname === "/cookies" || pathname === "/premium"} label={<><Cookie size={18}/> Extra</>}>
        <Link href="/cookies" aria-current={pathname === "/cookies" ? "page" : undefined}><Cookie size={16}/> My cookies</Link>
        <Link href="/premium" aria-current={pathname === "/premium" ? "page" : undefined}><Crown size={16}/> Oasis Premium</Link>
      </NavMenu>
      {canHost(role) && (
        <NavMenu id="hosting-links" active={pathname.startsWith("/events/")} label={<><BookOpen size={18}/> Event Hosting</>}>
          <Link href="/events/new"><CalendarPlus size={16}/> Create New Event</Link>
          <Link href="/events/myevents"><List size={16}/> My Events</Link>
          <a href="https://docs.virtual-oasis.co.uk/event-hosting/" target="_blank" rel="noopener noreferrer"><BookOpen size={16}/> Guide</a>
        </NavMenu>
      )}
      {canViewTeam(role) && <NavMenu id="admin-links" active={pathname.startsWith("/admin/")} label={<><Shield size={18}/> Team</>}>
        <Link href="/admin/health" aria-current={pathname === "/admin/health" ? "page" : undefined}><Activity size={16}/> Bot Health</Link>
      </NavMenu>}
      <Link href="/settings" className={pathname === "/settings" ? "nav-link active" : "nav-link"} aria-current={pathname === "/settings" ? "page" : undefined}><Settings size={18}/> Settings</Link>
    </nav>
    <div className="account"><span className="avatar">{avatar ? <img src={avatar} alt="" width="38" height="38" referrerPolicy="no-referrer"/> : name.slice(0, 1).toUpperCase()}<PremiumCrown expires={expires}/></span><div className="account-copy"><span className="account-name">{name}</span><span className="role-label">{role}</span></div><form action="/auth/logout" method="post"><button className="icon-button" aria-label="Log out" title="Log out"><LogOut size={17}/></button></form></div>
  </div></header>;
}
