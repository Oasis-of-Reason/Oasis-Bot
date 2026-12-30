import axios, { type AxiosResponse } from "axios";

const API_BASE = "https://api.vrchat.cloud/api/1";

export async function fetchGroupInstances(groupId: string, cookie: string) {
	return axios.get<unknown>(API_BASE + "/groups/" + encodeURIComponent(groupId) + "/instances", {
		headers: { "User-Agent": "OasisBot/1.0 (https://community.virtual-oasis.co.uk)", Cookie: cookie },
		timeout: 6500, maxRedirects: 0, validateStatus: () => true,
	});
}
const API_KEY = process.env.VRC_API_KEY || "JlE5Jldo5Jibnk5O5hTx6XVqsJu4WJ26";

export const platformMap: Record<string, string> = {
	pcvr: "standalonewindows",
	android: "android",
};

export const subtypeMap: Record<string, string> = {
	gaming: "gaming",
	social: "hangout",
	cinema: "film_media",
	art: "arts",
	wellness: "wellness",
};

export const subtypeImageMap: Record<string, string> = {
	gaming: "file_487be5f9-ac47-4dfa-89f6-d52b0d1bdebb",
	social: "file_487be5f9-ac47-4dfa-89f6-d52b0d1bdebb",
	cinema: "file_487be5f9-ac47-4dfa-89f6-d52b0d1bdebb",
	art: "file_487be5f9-ac47-4dfa-89f6-d52b0d1bdebb",
	wellness: "file_487be5f9-ac47-4dfa-89f6-d52b0d1bdebb",
};

export class VrcEventDescription {
	constructor(
		public title: string,
		public description: string,
		public category: string,
		public startAtISO: string,
		public durationMinutes: number,
		public imageId: string | null,
		public platforms: string[] | null,
		public sendCreationNotification: boolean | null,
		public hostEarlyJoinMinutes: number | null,
		public guestEarlyJoinMinutes: number | null,
	) { }
}

const authClient = axios.create({
	baseURL: API_BASE,
	headers: { "User-Agent": "OasisBot/1.0 (https://community.virtual-oasis.co.uk)" },
	params: { apiKey: API_KEY },
	timeout: 6000, maxRedirects: 0, validateStatus: () => true,
});

type AuthStep = "session check" | "sign-in" | "code verification" | "session confirmation";

export class VrcAuthError extends Error {
	constructor(step: AuthStep, reason: string, status?: number) {
		const http = status && Number.isInteger(status) && status >= 100 && status <= 599 ? ` (HTTP ${status})` : "";
		super(`VRChat ${step} failed${http}. ${reason}`);
	}
}

// Axios errors contain credentials, cookies and codes. Only expose fixed labels and known codes.
const networkCodes = new Set(["ECONNABORTED", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN", "ECONNRESET",
	"ECONNREFUSED", "ENETUNREACH", "EHOSTUNREACH", "CERT_HAS_EXPIRED", "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
	"ERR_TLS_CERT_ALTNAME_INVALID", "ERR_BAD_RESPONSE"]);

async function authRequest(step: AuthStep, request: Promise<AxiosResponse>) {
	const res = await request.catch(error => {
		const code = axios.isAxiosError(error) ? error.code : undefined;
		const reason = code && networkCodes.has(code) ? `Request error (${code}).` : "Request could not be completed.";
		throw new VrcAuthError(step, reason);
	});
	if (step === "session check" && res.status === 401) return res;
	if (res.headers["cf-mitigated"] === "challenge") {
		throw new VrcAuthError(step, "Received a browser challenge.", res.status);
	}
	if (/^text\/html/i.test(String(res.headers["content-type"] ?? ""))) {
		throw new VrcAuthError(step, "Received HTML instead of an API response.", res.status);
	}
	if (res.status !== 200) {
		const reason = res.status === 429 ? "Rate limited. Wait before retrying."
			: res.status === 403 ? "Access denied."
			: res.status === 401 ? "Authentication rejected."
			: res.status >= 500 ? "VRChat service error."
			: res.status >= 300 && res.status < 400 ? "Unexpected redirect."
			: "Unexpected API response.";
		throw new VrcAuthError(step, reason, res.status);
	}
	return res;
}

export async function isVrcCookieValid(cookie: string): Promise<boolean> {
	if (!cookie) return false;
	const res = await authRequest("session check", authClient.get("/auth/user", { headers: { Cookie: cookie } }));
	if (res.status === 401 || res.data?.requiresTwoFactorAuth?.length) return false;
	if (!res.data?.id) throw new VrcAuthError("session check", "Missing user ID.", res.status);
	return true;
}

export function parseAndMapArray(
	raw: string,
	dict: Record<string, string>
): string[] {
	if (!raw) return [];

	let arr: string[];

	try {
		// Parse JSON string into array
		const parsed = JSON.parse(raw);

		// Must be an array of strings
		if (!Array.isArray(parsed)) return [];
		arr = parsed.map(x => String(x));
	} catch {
		// Invalid JSON
		return [];
	}

	return mapArray(arr, dict);
}

export function mapArray(
	arr: string[],
	dict: Record<string, string>
): string[] {
	if (!arr) return [];

	// Map through dictionary, ignore unknown values
	const result: string[] = [];
	for (const key of arr) {
		if (dict[key.toLowerCase()] !== undefined) {
			result.push(dict[key.toLowerCase()]);
		}
	}

	return result;
}

export type VrcChallenge = { method: "totp" | "emailotp"; cookie: string };

export async function startVrcLogin(username: string, password: string) {
	// VRChat expects each value URL-encoded before Axios constructs the Basic auth header.
	const auth = { username: encodeURIComponent(username), password: encodeURIComponent(password) };
	const res = await authRequest("sign-in", authClient.get("/auth/user", { auth }));
	const cookie = mergeCookies(extractCookie(res.headers["set-cookie"]));
	if (!cookie) throw new VrcAuthError("sign-in", "Missing session cookie.", res.status);
	const methods: string[] = res.data?.requiresTwoFactorAuth ?? [];
	if (!Array.isArray(methods) || (!methods.length && !res.data?.id)) {
		throw new VrcAuthError("sign-in", "Unexpected account response.", res.status);
	}
	if (!methods.length && res.data?.id) return { cookie };
	const method = methods.includes("totp") ? "totp"
		: methods.includes("emailOtp") || methods.includes("otp") ? "emailotp" : null;
	if (!method) throw new VrcAuthError("sign-in", "Unsupported verification method.", res.status);
	return { challenge: { method, cookie } as VrcChallenge };
}

export async function finishVrcLogin(challenge: VrcChallenge, code: string) {
	const verify = await authRequest("code verification", authClient.post("/auth/twofactorauth/" + challenge.method + "/verify",
		{ code }, { headers: { Cookie: challenge.cookie } }));
	if (!verify.data?.verified) throw new VrcAuthError("code verification", "Code rejected.", verify.status);
	const cookie = mergeCookies(challenge.cookie.split("; "), extractCookie(verify.headers["set-cookie"]));
	const user = await authRequest("session confirmation", authClient.get("/auth/user", { headers: { Cookie: cookie } }));
	if (!user.data?.id || user.data.requiresTwoFactorAuth?.length) {
		throw new VrcAuthError("session confirmation", "Session still unverified.", user.status);
	}
	return { cookie: mergeCookies(cookie.split("; "), extractCookie(user.headers["set-cookie"])) };
}

export async function loginToVRChat(username: string, password: string, otpCode?: string) {
	const result = await startVrcLogin(username, password);
	if (!result.challenge) return result;
	if (!otpCode) throw Error("2FA required (" + result.challenge.method + "). Provide otp_code.");
	return finishVrcLogin(result.challenge, otpCode);
}

// ====== Create Group Calendar Event (unchanged) ======
export async function createGroupEvent(cookie: string, eventDesc: VrcEventDescription) {
	const start = new Date(eventDesc.startAtISO);

	const http = axios.create({
		baseURL: API_BASE,
		withCredentials: true,
		headers: {
			"User-Agent": "OasisBot/1.0",
			Cookie: cookie,
		},
		params: { apiKey: API_KEY },
		validateStatus: () => true,
	});

	// POST /calendar/{groupId}/event
	const res = await http.post(`/calendar/${"grp_99651034-24b5-495d-a21e-e11d00e813c6"}/event`, {
		title: eventDesc.title,
		description: truncateLongString(eventDesc.description),
		startsAt: eventDesc.startAtISO,//"2025-12-11T17:02:37Z",
		endsAt: addMinutesToISO(eventDesc.startAtISO, eventDesc.durationMinutes),
		category: eventDesc.category,
		imageId: eventDesc.imageId ?? null,
		languages: ["eng"],
		sendCreationNotification: eventDesc.sendCreationNotification,
		usesInstanceOverflow: true,
		platforms: eventDesc.platforms,
		accessType: "group",
		hostEarlyJoinMinutes: eventDesc.hostEarlyJoinMinutes ?? 15,
		guestEarlyJoinMinutes: eventDesc.guestEarlyJoinMinutes ?? 10,
	});

	if (res.status >= 200 && res.status < 300) return res.data;
	throw new Error(`VRC_CREATE_EVENT_FAILED (${res.status}): ${JSON.stringify(res.data)}`);
}

export async function createOrUpdateGroupEvent(
	cookie: string,
	groupId: string,
	eventDesc: VrcEventDescription,
	existingCalendarEventId?: string
) {
	const http = axios.create({
		baseURL: API_BASE,
		withCredentials: true,
		headers: {
			"User-Agent": "OasisBot/1.0",
			Cookie: cookie,
		},
		params: { apiKey: API_KEY },
		validateStatus: () => true,
	});

	const body = {
		title: eventDesc.title,
		description: truncateLongString(eventDesc.description),
		startsAt: eventDesc.startAtISO,
		endsAt: addMinutesToISO(eventDesc.startAtISO, eventDesc.durationMinutes),
		category: eventDesc.category,
		imageId: eventDesc.imageId ?? null,
		languages: ["eng"],
		sendCreationNotification: eventDesc.sendCreationNotification,
		usesInstanceOverflow: true,
		platforms: eventDesc.platforms,
		accessType: "group",
		hostEarlyJoinMinutes: eventDesc.hostEarlyJoinMinutes ?? 15,
		guestEarlyJoinMinutes: eventDesc.guestEarlyJoinMinutes ?? 10,
	};

	let res;

	if (existingCalendarEventId) {
		// PUT /calendar/{groupId}/{calendarId}/event  (update existing)
		res = await http.put(
			`/calendar/${groupId}/${existingCalendarEventId}/event`,
			body
		);

		if (res.status >= 200 && res.status < 300) return res.data;

		if (res.status === 429) {
			throw new Error(
				`VRC_UPDATE_EVENT_FAILED (${res.status}): Rate Limited, try again later.`
			);
		} else {
			throw new Error(
				`VRC_UPDATE_EVENT_FAILED (${res.status})`
			);
		}
	} else {
		// POST /calendar/{groupId}/event  (create new)
		res = await http.post(`/calendar/${groupId}/event`, body);

		if (res.status >= 200 && res.status < 300) return res.data;
		if (res.status === 429) {
			throw new Error(
				`VRC_CREATE_EVENT_FAILED (${res.status}): Rate Limited, try again later.`
			);
		} else {
			throw new Error(
				`VRC_CREATE_EVENT_FAILED (${res.status}): ${res.data.error.message}`
			);
		}
	}
}

function extractCookie(setCookie: string[] | undefined): string[] {
	if (!setCookie?.length) return [];
	// keep only name=value
	return setCookie.map(c => c.split(";")[0]).filter(Boolean);
}

function mergeCookies(...lists: (string | null | undefined | string[])[]): string {
	const parts = new Map<string, string>(); // name -> value
	for (const list of lists) {
		const arr = Array.isArray(list) ? list : (list ? [list as string] : []);
		for (const cookie of arr) {
			const [name, ...rest] = cookie.split("=");
			const value = rest.join("=");
			if (name && value) parts.set(name.trim(), value.trim());
		}
	}
	return Array.from(parts.entries()).map(([k, v]) => `${k}=${v}`).join("; ");
}

function addMinutesToISO(startISO: string, minutes: number): string {
	const start = new Date(startISO);
	const end = new Date(start.getTime() + minutes * 60_000);
	return end.toISOString();
}

function truncateLongString(str: string, max = 1000): string {
	if (str.length <= max) return str;

	// Reserve 3 chars for "..."
	const cutoff = max - 3;
	return str.slice(0, cutoff) + "...";
}
