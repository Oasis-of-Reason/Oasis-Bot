import { requireSession } from "@/lib/session";
import { CookiesView } from "@/components/cookies-view";
export const metadata = { title: "My cookies" };
export default async function CookiesPage() { const identity = await requireSession(); return <CookiesView name={identity.displayName}/>; }
