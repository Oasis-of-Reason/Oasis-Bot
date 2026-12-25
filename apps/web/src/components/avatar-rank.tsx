import { avatarRanks } from "@oasis/shared";

// Match both stored rank keys and the bot's human-readable detail labels.
export function AvatarRank({ value, decorative = false }: { value?: string | null; decorative?: boolean }) {
  const rank = value?.trim().toLowerCase().replace(/( or better|\+)$/, "");
  if (rank !== "excellent" && rank !== "good" && rank !== "medium" && rank !== "poor") return null;
  const label = "Avatar performance: " + avatarRanks[rank];
  return <img className="avatar-rank" src={"/images/rank-" + rank + ".png"} width={22} height={22}
    alt={decorative ? "" : label} title={label}/>;
}
