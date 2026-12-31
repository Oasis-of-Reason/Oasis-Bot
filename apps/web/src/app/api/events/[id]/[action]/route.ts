import { submitEvent } from "@/lib/submit-event";

export async function POST(request: Request, context: { params: Promise<{ id: string; action: string }> }) {
  const { id, action } = await context.params;
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647 || !["edit", "publish", "vrchat", "duplicate", "delete"].includes(action)) {
    return Response.json({ error: "Event not found." }, { status: 404 });
  }
  return submitEvent(request, "/" + id + "/" + action);
}
