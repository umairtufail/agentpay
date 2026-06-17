import { NextRequest } from "next/server";
import { runAgent } from "@/lib/server/agent-runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let prompt: string | undefined;
  try {
    const body = (await req.json()) as { prompt?: string };
    prompt = body.prompt;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!prompt || !prompt.trim()) {
    return Response.json({ error: "Prompt is required" }, { status: 400 });
  }

  const safePrompt = prompt.trim();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const event of runAgent(safePrompt)) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown agent error";
        const failure = {
          id: `error-${Date.now()}`,
          type: "error",
          title: "Stream failed",
          message,
          timestamp: new Date().toISOString()
        };
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(failure)}\n\n`));
      } finally {
        controller.enqueue(encoder.encode("event: done\ndata: {}\n\n"));
        controller.close();
      }
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive"
    }
  });
}
