import type { MouseEvent } from "react";

export function discordAppUrl(href: string) {
  const url = new URL(href);
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^www\./, "");
  if (host === "discord.com" && /^\/channels\/\d+\/\d+(?:\/\d+)?\/?$/.test(url.pathname)) {
    return "discord://-" + url.pathname.replace(/\/$/, "");
  }
  const invite = host === "discord.gg" ? /^\/([\w-]+)\/?$/.exec(url.pathname)
    : host === "discord.com" ? /^\/invite\/([\w-]+)\/?$/.exec(url.pathname) : null;
  return invite ? "discord://-/invite/" + invite[1] : null;
}

// Keep the web URL for copying, modified clicks and opening in a new tab.
export function openDiscord(event: MouseEvent<HTMLAnchorElement>) {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const target = discordAppUrl(event.currentTarget.href);
  if (!target) return;
  event.preventDefault();
  window.location.assign(target);
}
