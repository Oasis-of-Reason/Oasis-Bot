import { requireSession } from "@/lib/session";
import { readSettings } from "@/lib/bot-settings";
import { SettingsForm } from "@/components/settings-form";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const identity = await requireSession();
  const settings = await readSettings(identity.userId);
  return <>
    <div className="page-heading"><div><h1>Settings</h1>
      <p>Manage Discord DMs for events you join, host or cohost and personal reminders you create with <code>/remind-me</code>.</p>
    </div></div>
    <SettingsForm initial={settings}/>
  </>;
}
