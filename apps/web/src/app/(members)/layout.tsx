import { requireSession } from "@/lib/session";
import { MemberHeader } from "@/components/member-header";

export const dynamic = "force-dynamic";
export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const identity = await requireSession();
  return <div className="member-app"><MemberHeader name={identity.displayName} role={identity.role} avatar={identity.avatarUrl}/><main id="main" className="member-main">{children}</main><footer className="member-footer"><span>Made for moments together.</span><span>OASIS COMMUNITY</span></footer></div>;
}
