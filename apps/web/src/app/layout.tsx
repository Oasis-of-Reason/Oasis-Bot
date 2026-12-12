import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Oasis · A place to belong", template: "%s · Oasis" }, description: "Your Oasis community hub. Find upcoming events and check your cookies with your Discord account.", robots: { index: false, follow: false } };
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Per-request rendering lets Next attach the CSP nonce to its bootstrap scripts.
  await headers();
  return <html lang="en"><body><a className="skip-link" href="#main">Skip to content</a>{children}</body></html>;
}
