import { CalendarView } from "@/components/calendar-view";
import { GroupInstances } from "@/components/group-instances";
import Link from "next/link";
import { CalendarCheck, ChartColumn, Cookie, Trophy, CalendarDays, Users, UserRoundCheck, Clock3, Star, Medal, Dices, ChartPie } from "lucide-react";
import { Stat } from "@/components/dashboard-stat";
import { cookieShare } from "@/lib/dashboard-summary";
import { getCookieStanding, prisma } from "@oasis/database";
import { categories } from "@/components/event-categories";
import { MonthlyAttendance } from "@/components/monthly-attendance";
import { requireSession } from "@/lib/session";
import { getConfig } from "@/lib/config";
import { getEventStats } from "@/lib/event-stats";

export const metadata = { title: "Dashboard" };

function duration(minutes: number) {
  const hours = Math.floor(minutes / 60).toLocaleString("en-GB");
  return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
}

async function MyStats() {
  const { userId, role } = await requireSession();
  const { guildId } = getConfig();
  const [{ balance, rank }, { attended, minutes, attendanceRank, favourite, starts, hosting }, record, community] = await Promise.all([
    getCookieStanding(guildId, userId), getEventStats(guildId, userId, role),
    prisma.cookiesUser.findUnique({ where: { guildId_userId: { guildId, userId } }, select: { mostCookiesLost: true } }),
    prisma.cookiesUser.aggregate({ where: { guildId, cookies: { gt: 0 } }, _sum: { cookies: true } }),
  ]);
  return <section aria-label="My stats">
    <h2 className="stats-heading">Events</h2>
    <MonthlyAttendance starts={starts}>
      <Stat icon={CalendarCheck} label="Events attended" value={attended}/>
      <Stat icon={Medal} label="Attendance rank" value={attendanceRank === null ? "Unranked" : "#" + attendanceRank.toLocaleString("en-GB")}/>
      <Stat icon={Clock3} label="Total hours attended" value={duration(minutes)}/>
      <Stat icon={Star} label="Favourite event category" value={favourite ? categories[favourite]?.label ?? favourite : "—"}/>
    </MonthlyAttendance>
    <h2 className="stats-heading">Cookies</h2>
    <dl className="dashboard-stats">
      <Stat icon={Cookie} label="Cookie balance" value={balance}/>
      <Stat icon={Trophy} label="Cookie rank" value={rank === null ? "Unranked" : "#" + rank.toLocaleString("en-GB")}/>
      <Stat icon={ChartPie} label="Share of community cookies" value={cookieShare(balance, community._sum.cookies ?? 0)}/>
      <Stat icon={Dices} label="Most cookies lost in one gamble" value={record?.mostCookiesLost ?? 0}/>
    </dl>
    {hosting && <>
      <h2 className="stats-heading">Hosting</h2>
      <dl className="dashboard-stats">
        <Stat icon={CalendarDays} label="Events hosted" value={hosting.hosted}/>
        <Stat icon={Clock3} label="Total hours hosted" value={duration(hosting.minutes)}/>
        <Stat icon={Users} label="Total attendance at your events" value={hosting.guests}/>
        <Stat icon={UserRoundCheck} label="Unique attendees at your events" value={hosting.uniqueGuests}/>
      </dl>
    </>}
  </section>;
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const stats = (await searchParams).tab === "stats";
  return <>
    <div className="page-heading dashboard-heading">
      <h1>Dashboard</h1>
    </div>
    <GroupInstances/>
    <nav className="dashboard-tabs" aria-label="Dashboard">
      <Link href="/dashboard" aria-current={!stats ? "page" : undefined}><CalendarCheck size={18}/> My Signups</Link>
      <Link href="/dashboard?tab=stats" aria-current={stats ? "page" : undefined}><ChartColumn size={18}/> My stats</Link>
    </nav>
    {stats ? <MyStats/> : <CalendarView personal/>}
  </>;
}
