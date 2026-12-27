import { requireSession } from "@/lib/session";
import { CalendarView } from "@/components/calendar-view";
export const metadata = { title: "Calendar" };
export default async function CalendarPage() { await requireSession(); return <CalendarView/>; }
