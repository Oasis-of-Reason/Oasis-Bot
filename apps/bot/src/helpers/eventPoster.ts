import type { AnyThreadChannel } from "discord.js";

export const defaultPoster = "https://cdn.discordapp.com/attachments/1414942384273227806/1442982567853949133/VRChat_2025-11-22_21-19-54.942_2160x3840.png?";

const cache = new Map<string, { until: number; url: Promise<string | null> }>();

function attachment(value: string | null) {
  if (!value?.startsWith("https://cdn.discordapp.com/attachments/")) return null;
  try { return new URL(value); } catch { return null; }
}

// Discord signs attachment URLs for a limited time. Read the current embed
// only after checking thread access, and never use a different attachment.
export async function eventPoster(thread: AnyThreadChannel, event: {
  imageUrl: string | null; publishedThreadMessageId: string | null;
}) {
  const original = attachment(event.imageUrl);
  const messageId = event.publishedThreadMessageId;
  if (!original || !messageId) return event.imageUrl;
  const now = Date.now();
  if (parseInt(original.searchParams.get("ex") ?? "", 16) * 1000 > now + 60000) return event.imageUrl;
  const key = thread.id + "/" + messageId + original.pathname;
  const saved = cache.get(key);
  if (saved && saved.until > now) return saved.url;
  const url = thread.messages.fetch({ message: messageId, force: true }).then(message => {
    for (const embed of message.embeds) {
      const fresh = attachment(embed.image?.url ?? null);
      if (fresh && fresh.pathname === original.pathname) return fresh.href;
    }
    return event.imageUrl;
  }).catch(() => event.imageUrl);
  if (cache.size >= 500) cache.delete(cache.keys().next().value!);
  cache.set(key, { until: now + 5 * 60000, url });
  return url;
}
