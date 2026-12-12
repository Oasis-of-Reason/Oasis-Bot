"use client";
import { CloudOff } from "lucide-react";
export default function MemberError({ reset }: { reset: () => void }) {
  return <main id="main" className="error-page"><CloudOff size={36}/><h1>A brief pause.</h1><p>We couldn’t load your community space. Please try again in a moment.</p><div className="hero-actions"><button className="button button-primary" onClick={reset}>Try again</button><a className="button button-ghost" href="/">Back to Oasis</a></div></main>;
}
