"use client";
import { openDiscord } from "./discord-link";
import { DiscordIcon, VRChatIcon } from "./brand";

export function CommunityLinks({ showDiscord = true }: { showDiscord?: boolean }) {
  return <>
    <a className="button button-ghost" aria-label="VRChat group" href="https://vrchat.com/home/group/grp_0e886959-871b-4ce2-bc9f-d84987eba6fe/settings/roles" target="_blank" rel="noopener noreferrer"><VRChatIcon/><span>VRChat group</span></a>
    {showDiscord && <a className="button button-ghost" aria-label="Discord server" href="https://discord.gg/virtual-oasis" onClick={openDiscord} target="_blank" rel="noopener noreferrer"><DiscordIcon/><span>Discord server</span></a>}
  </>;
}
