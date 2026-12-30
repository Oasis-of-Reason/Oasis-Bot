import { prisma } from "@oasis/database";
import { oasisGroupId, type GroupInstanceSummary } from "@oasis/shared";
import { fetchGroupInstances } from "./vrcHelpers";

const regions = new Map([
  ["eu", "Europe"], ["us", "US West"], ["use", "US East"], ["jp", "Japan"],
]);
const accessTypes = new Map<string, GroupInstanceSummary["access"]>([
  ["members", "Group only"], ["plus", "Group+"], ["public", "Group public"],
]);

// Only include standard group launch parameters. Never pass through private
// nonces, unknown access flags, or extra URL parameters from the API.
function launchUrl(location: string, groupId: string) {
  const [id, ...tags] = location.split("~");
  if (!/^wrld_[a-f0-9-]{36}:[a-zA-Z0-9_-]+$/.test(id)) return null;
  if (!tags.every(tag => tag === "group(" + groupId + ")" ||
    /^(groupAccessType\((members|plus|public)\)|region\([a-z]+\)|ageGate|queue|canRequestInvite)$/i.test(tag))) return null;
  return "vrchat://launch?ref=community.virtual-oasis.co.uk&id=" + location + "&attach=1";
}

export function summarizeInstances(rows: unknown, groupId: string = oasisGroupId): GroupInstanceSummary[] {
  if (!Array.isArray(rows)) throw Error("Unexpected VRChat response");
  const seen = new Set<string>();
  const result: GroupInstanceSummary[] = [];
  for (const row of rows) {
    const location = row?.location;
    if (typeof location !== "string" || !location.includes("~group(" + groupId + ")") ||
        seen.has(location) || row.closedAt || row.hidden || row.roleIds?.length ||
        /~(?:hidden|private|friends|roleIds|groupRoleIds)(?:\(|~|$)/i.test(location)) continue;
    const access = accessTypes.get(/~groupAccessType\((\w+)\)/.exec(location)?.[1] ?? "");
    if (!access || typeof row.world?.name !== "string" || !row.world.name.trim() ||
        !Number.isSafeInteger(row.memberCount) || row.memberCount < 0) continue;
    seen.add(location);
    const region = regions.get(/~region\((\w+)\)/.exec(location)?.[1] ?? "") ?? null;
    result.push({ world: row.world.name.trim(), members: row.memberCount, region, access, joinUrl: launchUrl(location, groupId) });
  }
  return result.sort((a, b) => b.members - a.members);
}

// One feed per bot server. Share in-flight requests and cache failures too.
export function instanceFeed(guildId: string) {
  let nextCheck = 0;
  let pending: Promise<GroupInstanceSummary[] | null> | undefined;
  async function read() {
    const config = await prisma.guildConfig.findUnique({
      where: { id: guildId }, select: { vrcGroupId: true, vrcLoginToken: true },
    });
    if (!config?.vrcLoginToken) return null;
    const local = process.env.OASIS_LOCAL_TEST === "1";
    const groupId = (local && process.env.VRC_TEST_GROUP_ID) || config.vrcGroupId || oasisGroupId;
    if (!local && groupId !== oasisGroupId) return null;
    if (!/^grp_[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(groupId)) return null;
    const response = await fetchGroupInstances(groupId, config.vrcLoginToken);
    if (response.status !== 200) {
      if (response.status === 429) {
        const retry = Number(response.headers["retry-after"]);
        nextCheck = Date.now() + Math.max(300, Number.isFinite(retry) ? retry : 0) * 1000;
      }
      console.warn("VRChat group instances unavailable, HTTP", response.status);
      return null;
    }
    return summarizeInstances(response.data, groupId);
  }
  return () => {
    if (!pending || Date.now() >= nextCheck) {
      nextCheck = Date.now() + 60_000;
      pending = read().catch(() => {
        console.warn("Unable to load VRChat group instances");
        return null;
      });
    }
    return pending;
  };
}
