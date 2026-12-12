import Link from "next/link";

export function Brand() {
  return <Link href="/" className="brand" aria-label="Oasis homepage">
    <svg width="37" height="37" viewBox="0 0 40 40" fill="none" aria-hidden="true"><rect x="1" y="1" width="38" height="38" rx="13" stroke="currentColor" opacity=".35"/><path d="M8 23c5-9 9-9 13-1s7 7 11-2M8 29c5-9 9-9 13-1s7 7 11-2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/><circle cx="26" cy="12" r="3" fill="currentColor"/></svg>
    <span>oasis<span className="brand-caption">a place to belong</span></span>
  </Link>;
}

export function DiscordIcon({ size = 20 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.7 5.2a18 18 0 0 0-4.3-1.3l-.5 1a16 16 0 0 0-5.8 0l-.5-1a18 18 0 0 0-4.3 1.3C1.6 9.3.8 13.4 1.2 17.4a18 18 0 0 0 5.3 2.7l1.1-1.8-1.7-.8.4-.3a13 13 0 0 0 11.4 0l.4.3-1.7.8 1.1 1.8a18 18 0 0 0 5.3-2.7c.5-4.6-.8-8.6-3.1-12.2ZM8.5 14.8c-1 0-1.7-.9-1.7-2s.7-2 1.7-2 1.7.9 1.7 2-.7 2-1.7 2Zm7 0c-1 0-1.7-.9-1.7-2s.7-2 1.7-2 1.7.9 1.7 2-.7 2-1.7 2Z"/></svg>;
}
