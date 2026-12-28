import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { eventsPerPage } from "@oasis/shared";

export function EventPages({ page, total, href }: { page: number; total: number; href: (page: number) => string }) {
  const pages = Math.ceil(total / eventsPerPage);
  if (pages < 2) return null;
  return <nav className="browse-pages" aria-label="Event pages">
    {page > 1 && <Link href={href(page - 1)} rel="prev"><ChevronLeft size={15}/>Previous</Link>}
    <span>Page {page} of {pages}</span>
    {page < pages && <Link href={href(page + 1)} rel="next">Next<ChevronRight size={15}/></Link>}
  </nav>;
}
