import Link from "next/link";
export default function NotFound() { return <main id="main" className="error-page"><h1>Page not found</h1><p>We couldn’t find that page.</p><Link href="/" className="button button-primary">Back to Virtual Oasis</Link></main>; }
