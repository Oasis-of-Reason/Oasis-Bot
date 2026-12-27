"use client";

import { useState, type FormEvent } from "react";
import { Bell, Clock3, BellRing } from "lucide-react";
import type { Preferences } from "@/lib/preferences";

export function SettingsForm({ initial }: { initial: Preferences }) {
  const [saved, setSaved] = useState(initial);
  const [advance, setAdvance] = useState(initial.reminderNotifications);
  const [minutes, setMinutes] = useState(String(initial.reminderMinutesBefore));
  const [start, setStart] = useState(initial.eventStartingNotifications);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const busy = status === "saving";
  const changes: Partial<Preferences> = {};
  if (advance !== saved.reminderNotifications) changes.reminderNotifications = advance;
  if (start !== saved.eventStartingNotifications) changes.eventStartingNotifications = start;
  if (minutes !== String(saved.reminderMinutesBefore)) changes.reminderMinutesBefore = Number(minutes);

  function load(values: Preferences) {
    setAdvance(values.reminderNotifications);
    setMinutes(String(values.reminderMinutesBefore));
    setStart(values.eventStartingNotifications);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !Object.keys(changes).length) return;
    setStatus("saving");
    try {
      const response = await fetch("/api/settings", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(changes),
      });
      if (response.status === 401) { window.location.assign("/?notice=sign-in"); return; }
      if (!response.ok) throw new Error();
      const values: Preferences = await response.json();
      setSaved(values);
      load(values);
      setStatus("saved");
    } catch { setStatus("error"); }
  }

  return <form className="preferences" onSubmit={submit} onChange={() => setStatus("idle")}>
    <fieldset disabled={busy}>
      <legend>Discord notifications</legend>
      <label className="preference">
        <Bell aria-hidden="true" size={20}/>
        <span>Advance reminders<small id="advance-note">Send me a DM before an event or personal reminder.</small></span>
        <input type="checkbox" role="switch" aria-label="Advance reminders" aria-describedby="advance-note" checked={advance} onChange={e => setAdvance(e.target.checked)}/>
      </label>
      <label className="preference">
        <Clock3 aria-hidden="true" size={20}/>
        <span>Minutes before<small id="minutes-note">Choose 0 to 1,440 minutes. Zero turns off advance reminders.</small></span>
        <input type="number" aria-label="Minutes before" aria-describedby="minutes-note" min="0" max="1440" step="1" required value={minutes} onChange={e => setMinutes(e.target.value)}/>
      </label>
      {advance && minutes !== "" && Number(minutes) === 0 && <p className="settings-warning">Advance reminders are paused. Enter at least 1 minute to receive them.</p>}
      <label className="preference">
        <BellRing aria-hidden="true" size={20}/>
        <span>Start-time notifications<small id="start-note">Send me a DM when an event starts or a personal reminder is due.</small></span>
        <input type="checkbox" role="switch" aria-label="Start-time notifications" aria-describedby="start-note" checked={start} onChange={e => setStart(e.target.checked)}/>
      </label>
      <div className="settings-actions">
        <button type="submit" className="button button-primary" disabled={!Object.keys(changes).length}>{busy ? "Saving…" : "Save changes"}</button>
        <button type="button" className="button button-ghost" disabled={!Object.keys(changes).length} onClick={() => { load(saved); setStatus("idle"); }}>Cancel</button>
        <span role="status">{status === "saved" && "Settings saved."}</span>
        {status === "error" && <span role="alert">Couldn’t save settings. Please try again.</span>}
      </div>
    </fieldset>
  </form>;
}
