import { premiumAccount } from "@/lib/premium";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { Brand } from "@/components/brand";
import { MemberHeader } from "@/components/member-header";
import { getSession } from "@/lib/session";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Virtual Oasis", template: "%s · Virtual Oasis" }, description: "View the Virtual Oasis event calendar and your cookie balance using your Discord account.", robots: { index: false, follow: false } };
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Per-request rendering lets Next attach the CSP nonce to its bootstrap scripts.
  await headers();
  const identity = await getSession();
  return <html lang="en"><body>
    <a className="skip-link" href="#main">Skip to content</a>
    <div className="landing">
      {identity
        ? <MemberHeader expires={(await premiumAccount(identity.userId)).expires} name={identity.displayName} role={identity.role} avatar={identity.avatarUrl}/>
        : <header className="site-header"><div className="landing-header">
            <Brand/>
            <nav aria-label="Main navigation">
              <a className="button button-primary" href="/auth/login">Log in</a>
            </nav>
          </div></header>}
      <div className="landing-body"><div className="landing-content">{children}</div></div>
      <footer className="landing-footer" aria-hidden="true" />
    </div>
  </body></html>;
}
