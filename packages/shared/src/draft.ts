export const categories = { GAMING: "Gaming", SOCIAL: "Social", CINEMA: "Cinema", WELLNESS: "Wellness", ART: "Art" } as const;
export const avatarRanks = { verypoor: "No restriction", poor: "Poor+", medium: "Medium+", good: "Good+", excellent: "Excellent" } as const;
export const instances = { Group: "Group only", "Group+": "Group Plus" } as const;
export const posterLimit = 8 * 1024 * 1024;
export const draftLimit = posterLimit + 65536;

export interface DraftInput {
  title: string;
  activity: string;
  description: string;
  type: "DISCORD" | "VRCHAT";
  subtype: keyof typeof categories;
  platforms: string[];
  requirements: string;
  scope: string;
  capacityCap: number;
  startTime: Date;
  lengthMinutes: number;
}

export function parseDraft(form: FormData, originalStart?: string): DraftInput {
  function text(key: string, max: number) {
    const raw = form.get(key);
    // Multipart forms encode textarea line breaks as CRLF. Match the browser counter.
    const value = key === "description" && typeof raw === "string" ? raw.replace(/\r\n?/g, "\n") : raw;
    if (typeof value !== "string" || !value.trim() || value.length > max) throw Error("Invalid " + key);
    return value.trim();
  }
  function number(key: string) {
    const raw = text(key, 5);
    if (!/^\d+$/.test(raw) || Number(raw) > 43200) throw Error("Invalid " + key);
    return Number(raw);
  }
  function option<T extends object>(key: string, choices: T) {
    const value = text(key, 30);
    if (!Object.hasOwn(choices, value)) throw Error("Invalid " + key);
    return value as keyof T & string;
  }
  const type = option("type", { DISCORD: true, VRCHAT: true });
  const platforms = type === "VRCHAT" ? [...new Set(form.getAll("platforms").map(String))] : [];
  if (type === "VRCHAT" && (!platforms.length || platforms.some(p => p !== "PCVR" && p !== "Android"))) {
    throw Error("Choose a VRChat platform.");
  }
  const raw = text("startTime", 30);
  const startTime = new Date(raw);
  if (!Number.isFinite(+startTime) || startTime.toISOString() !== raw || (raw !== originalStart && +startTime <= Date.now()) || startTime.getUTCFullYear() > 9999) {
    throw Error("Choose a future start time.");
  }
  return {
    title: text("title", 90), activity: text("activity", 50), description: text("description", 4000),
    capacityCap: number("capacityCap"), lengthMinutes: number("lengthMinutes"), startTime,
    type, subtype: option("subtype", categories), platforms,
    requirements: type === "VRCHAT" ? option("requirements", avatarRanks) : "",
    scope: type === "VRCHAT" ? option("scope", instances) : "",
  };
}

export const maxCohosts = 25;
export interface Cohost { id: string; name: string; username: string }
