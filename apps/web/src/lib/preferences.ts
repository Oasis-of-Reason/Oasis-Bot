export type Preferences = {
  reminderNotifications: boolean;
  reminderMinutesBefore: number;
  eventStartingNotifications: boolean;
};

export const defaults: Preferences = {
  reminderNotifications: true,
  reminderMinutesBefore: 30,
  eventStartingNotifications: true,
};

export function parseChanges(value: unknown): Partial<Preferences> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const changes: Partial<Preferences> = {};
  for (const [key, field] of Object.entries(value)) {
    if (key === "reminderMinutesBefore") {
      if (typeof field !== "number" || !Number.isInteger(field) || field < 0 || field > 1440) return null;
      changes[key] = field;
    } else if (key === "reminderNotifications" || key === "eventStartingNotifications") {
      if (typeof field !== "boolean") return null;
      changes[key] = field;
    } else return null;
  }
  return Object.keys(changes).length ? changes : null;
}
