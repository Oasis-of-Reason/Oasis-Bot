import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";
export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  await requireSession();
  return <main id="main" className="member-main">{children}</main>;
}
