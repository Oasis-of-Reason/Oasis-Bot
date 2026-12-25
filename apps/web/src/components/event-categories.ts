import { Gamepad2, Film, Palette, Heart, MessageCircle } from "lucide-react";

export const categories: Record<string, { label: string; icon: typeof Gamepad2; color: string }> = {
  GAMING: { label: "Gaming", icon: Gamepad2, color: "violet" }, SOCIAL: { label: "Social", icon: MessageCircle, color: "sky" },
  CINEMA: { label: "Cinema", icon: Film, color: "rose" }, ART: { label: "Art", icon: Palette, color: "amber" }, WELLNESS: { label: "Wellness", icon: Heart, color: "mint" },
};
export const participationLabels = { host: "Host", cohost: "Co-host", signup: "Signed up" };
