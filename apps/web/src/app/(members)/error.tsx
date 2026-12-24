"use client";
export default function MemberError({ reset }: { reset: () => void }) {
  return <div className="error-page"><h1>Unable to load page</h1><p>Please try again.</p><div className="hero-actions"><button className="button button-primary" onClick={reset}>Try again</button><a className="button button-ghost" href="/">Back to Virtual Oasis</a></div></div>;
}
