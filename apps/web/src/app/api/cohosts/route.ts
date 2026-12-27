import { submitEvent } from "@/lib/submit-event";

export function POST(request: Request) {
  return submitEvent(request, "/cohosts");
}
