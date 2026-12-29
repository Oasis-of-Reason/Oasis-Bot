import { requireSession } from "@/lib/session";
import { premiumAccount } from "@/lib/premium";
import { PremiumButton } from "@/components/premium-button";
import "./premium.css";

export const metadata = { title: "Oasis Premium" };

export default async function PremiumPage() {
  const user = await requireSession();
  return <PremiumButton {...await premiumAccount(user.userId)}/>;
}
