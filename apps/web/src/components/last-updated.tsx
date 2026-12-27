export function LastUpdated({ updatedAt, zone }: { updatedAt: string; zone: string }) {
  if (!zone) return null;
  return <div className="calendar-footnote">
    <span>Last Updated <time dateTime={updatedAt}>{new Date(updatedAt).toLocaleTimeString("en-GB", {
      hour: "2-digit", minute: "2-digit", timeZone: zone,
    })}</time></span>
  </div>;
}
