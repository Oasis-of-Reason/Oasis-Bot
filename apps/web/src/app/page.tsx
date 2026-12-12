import { CalendarDays, Cookie, Sparkles, ShieldCheck } from "lucide-react";
import { Brand, DiscordIcon } from "@/components/brand";

const notices: Record<string, string> = {
  "sign-in": "Sign in with Discord to see your community calendar and cookies.",
  unconfigured: "Discord sign-in is not ready yet. Please check back soon.",
  cancelled: "Sign-in cancelled. You can try again whenever you’re ready.",
  membership: "This space is for Oasis members. You’ll need an eligible community role in our Discord server.",
  "login-failed": "We couldn’t complete your sign-in. Please try again.",
  "login-expired": "Your sign-in expired or lost its connection to this browser. Please start again here and finish in the same browser.",
};

export default async function Home({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  return <>
    <div className="landing">
      <div className="landscape" aria-hidden="true" />
      <header className="landing-header"><Brand /><a className="quiet-link" href="#about">Our community <Sparkles size={15}/></a></header>
      <main id="main" className="hero">
        <div className="eyebrow"><span className="little-star">✦</span> YOUR COMMUNITY, A LITTLE CLOSER</div>
        <h1>Good company.<br/><span>Great moments.</span></h1>
        <p className="hero-copy">A little escape. A familiar face. A place to call yours.<br className="desktop-break"/> Welcome to your corner of the universe.</p>
        {notice && notices[notice] && <p className="notice" role="status">{notices[notice]}</p>}
        <div className="hero-actions"><a className="button button-primary" href="/auth/login"><DiscordIcon/> Log in with Discord</a><a className="button button-ghost" href="#about">Find out more</a></div>
        <p className="login-note"><ShieldCheck size={14}/> One Discord account. Your Oasis community.</p>
      </main>
      <div className="horizon-caption"><span>MAKE A LITTLE SPACE FOR GOOD TIMES</span><span className="caption-line"/><span>DISCORD · VRCHAT · YOU</span></div>
    </div>
    <section id="about" className="about-section" aria-labelledby="about-title">
      <div className="about-intro"><p className="eyebrow">SAME PEOPLE. MORE POSSIBILITIES.</p><h2 id="about-title">Your next good moment<br/>starts with showing up.</h2><p>Whether it’s a night in Discord or a meet-up in VRChat, keep your community close. Sign in to see what’s happening in Oasis.</p></div>
      <div className="about-tools"><div><span className="feature-icon violet"><CalendarDays size={24}/></span><h3>Find your next hangout.</h3><p>See what’s on, when it starts, and where to join. Your community calendar, all in one place.</p></div><div><span className="feature-icon amber"><Cookie size={24}/></span><h3>A little cookie check.</h3><p>See the cookies you’ve collected in Oasis, with the same balance you’ll find in Discord.</p></div></div>
    </section>
    <footer className="site-footer"><Brand/><p>Good people. Shared moments. Oasis.</p><a href="/auth/login">Member sign-in</a></footer>
  </>;
}
