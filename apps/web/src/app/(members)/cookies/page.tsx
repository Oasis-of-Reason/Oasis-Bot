import { randomInt } from "node:crypto";
import { requireSession } from "@/lib/session";
import { CookiesView } from "@/components/cookies-view";
import { shionLines } from "@/lib/shion-lines";

export const metadata = { title: "My cookies" };

export default async function CookiesPage() {
  await requireSession();
  return <CookiesView quip={shionLines[randomInt(shionLines.length)]}/>;
}
