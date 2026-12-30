"use client";
import { RefreshCw, Users } from "lucide-react";
import type { GroupInstanceSummary } from "@oasis/shared";
import { VRChatIcon } from "./brand";
import { useCommunityData } from "./use-community-data";

export function GroupInstances() {
  const { data, error, loading, refresh } = useCommunityData<{ instances: GroupInstanceSummary[] }>("/api/vrchat/instances");
  const rows = data?.instances ?? [];
  return <section className="group-instances" aria-labelledby="instances-title">
    <div className="instances-heading">
      <h2 id="instances-title"><VRChatIcon size={23}/>Active Virtual Oasis instances</h2>
      <span role="status">
        {error || (!data ? "Checking VRChat…" : rows.length
          ? <span className="live-label"><i/>{rows.length} live</span>
          : "No active instances")}
      </span>
      <button type="button" className="icon-button" title="Refresh instances" aria-label="Refresh instances"
        onClick={refresh} disabled={loading}><RefreshCw size={16} className={loading ? "spinning" : ""}/></button>
    </div>
    {!error && rows.length > 0 && <ul>
      {rows.map(({ world, members, region, access, joinUrl }, index) => <li key={joinUrl ?? index}>
        <strong>{world}</strong>
        <span>{access}{region && " · " + region}</span>
        <span className="instance-members"><Users size={15}/>{members} {members === 1 ? "group member" : "group members"}</span>
        {joinUrl ? <a className="button button-primary instance-join" href={joinUrl}
          aria-label={"Join " + world + " in VRChat"} title="Open this instance in VRChat">Join</a>
          : <button className="button instance-join" disabled title="Direct link unavailable for this instance">Join</button>}
      </li>)}
    </ul>}
  </section>;
}
