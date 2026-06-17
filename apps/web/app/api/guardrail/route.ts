import { readGuardrailSnapshot } from "@/lib/server/guardrail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const snapshot = await readGuardrailSnapshot();
  return Response.json(snapshot);
}
