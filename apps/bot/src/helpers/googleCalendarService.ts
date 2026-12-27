import { google, calendar_v3 } from "googleapis";

export function calendarCredentials() {
  // Let Application Default Credentials handle the mounted Docker file.
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS || !process.env.GOOGLE_CREDENTIALS_JSON) return undefined;
  try {
    const { type, client_email, private_key } = JSON.parse(process.env.GOOGLE_CREDENTIALS_JSON);
    if (type === "service_account" && typeof client_email === "string" && client_email.trim()
      && typeof private_key === "string" && private_key.includes("-----BEGIN PRIVATE KEY-----")) {
      return { type, client_email, private_key };
    }
  } catch {
    // JSON parser errors may include fragments of the private key.
  }
  throw new Error("GOOGLE_CREDENTIALS_JSON must contain a Google service account JSON object");
}

export class GoogleCalendarService {
  private calendar!: calendar_v3.Calendar;

  private googleAuth = new google.auth.GoogleAuth({
    credentials: calendarCredentials(),
    scopes: ["https://www.googleapis.com/auth/calendar"],
  });

  async init() {
    this.calendar = google.calendar({
      version: "v3",
      auth: this.googleAuth,
    });

    // optional sanity check
    await this.calendar.calendarList.list({ maxResults: 1 });
  }

  get client() {
    if (!this.calendar) throw new Error("GoogleCalendarService not initialized");
    return this.calendar;
  }
}

// singleton instance
export const calendarService = new GoogleCalendarService();
