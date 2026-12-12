"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Cookie, LogOut } from "lucide-react";
import { Brand } from "./brand";
import type { CommunityRole } from "@oasis/shared";

export function MemberHeader({ name, role, avatar }: { name: string; role: CommunityRole; avatar: string | null }) {
  const pathname = usePathname();
  return <header className="member-header"><div className="member-header-inner"><Brand/>
    <nav aria-label="Main navigation"><Link href="/calendar" className={pathname === "/calendar" ? "nav-link active" : "nav-link"} aria-current={pathname === "/calendar" ? "page" : undefined}><CalendarDays size={18}/> Calendar</Link><Link href="/cookies" className={pathname === "/cookies" ? "nav-link active" : "nav-link"} aria-current={pathname === "/cookies" ? "page" : undefined}><Cookie size={18}/> My cookies</Link></nav>
    <div className="account"><span className="avatar">{avatar ? <img src={avatar} alt="" width="38" height="38" referrerPolicy="no-referrer"/> : name.slice(0, 1).toUpperCase()}</span><div className="account-copy"><span className="account-name">{name}</span><span className="role-label">{role}</span></div><form action="/auth/logout" method="post"><button className="icon-button" aria-label="Log out" title="Log out"><LogOut size={17}/></button></form></div>
  </div></header>;
}
