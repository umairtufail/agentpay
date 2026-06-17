import { getLiveKitConfig } from "@/lib/server/livekit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const config = getLiveKitConfig();
  return Response.json({
    configured: config.configured,
    url: config.url ?? null
  });
}
