import { DiscordIcon } from "@/components/brand";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { CommunityLinks } from "@/components/community-links";

const notices: Record<string, string> = {
  "sign-in": "Sign in with Discord to see your community calendar and cookies.",
  unconfigured: "Discord sign-in is not ready yet. Please check back soon.",
  cancelled: "Sign-in cancelled. You can try again whenever you’re ready.",
  membership: "This space is for Virtual Oasis members. You’ll need an eligible community role in our Discord server.",
  "login-failed": "We couldn’t complete your sign-in. Please try again.",
  "login-expired": "Your sign-in expired or lost its connection to this browser. Please start again here and finish in the same browser.",
};

export default async function Home({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  if (await getSession()) redirect("/dashboard");
  const { notice } = await searchParams;
  return <main id="main" className="hero">
    <img className="hero-logo" src="/images/logo.png" alt="" width={160} height={160}/>
    <h1>Virtual Oasis</h1>
    <p className="hero-subtitle">An EU-Focused VRChat Social Group</p>
    {notice && notices[notice] && <p className="notice" role="status">{notices[notice]}</p>}
    <div className="hero-actions">
      <a className="button button-primary" href="/auth/login"><DiscordIcon/> Log in with Discord</a>
      <a className="button button-ghost" href="/about">Find out more</a>
      <div className="hero-community"><CommunityLinks/></div>
    </div>
  </main>;
}
