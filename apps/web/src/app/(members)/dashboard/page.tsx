import { CalendarView } from "@/components/calendar-view";
import { CommunityLinks } from "@/components/community-links";

export const metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return <>
    <div className="page-heading dashboard-heading">
      <h1>Dashboard</h1>
      <div className="community-links"><CommunityLinks showDiscord={false}/></div>
    </div>
    <CalendarView personal/>
  </>;
}
