import { NextRequest } from "next/server";
import { AccessToken } from "livekit-server-sdk";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  const livekitUrl = process.env.LIVEKIT_URL;

  if (!apiKey || !apiSecret || !livekitUrl) {
    return Response.json({ error: "LiveKit is not configured on the server" }, { status: 503 });
  }

  let roomName = `agentpay-${Date.now()}`;
  let participantName = `user-${Math.random().toString(36).slice(2, 9)}`;

  try {
    const body = (await req.json()) as { roomName?: string; participantName?: string };
    if (body.roomName?.trim()) roomName = body.roomName.trim();
    if (body.participantName?.trim()) participantName = body.participantName.trim();
  } catch {
    // use defaults
  }

  const token = new AccessToken(apiKey, apiSecret, {
    identity: participantName,
    name: participantName,
    ttl: "15m"
  });

  token.addGrant({
    room: roomName,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true
  });

  return Response.json({
    token: await token.toJwt(),
    url: livekitUrl,
    roomName,
    participantName
  });
}
