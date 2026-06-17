"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Room, RoomEvent, type RemoteParticipant } from "livekit-client";

const PROMPT_TOPIC = "purchase_prompt";

export type VoiceStatus = "idle" | "connecting" | "listening" | "error";

interface UseLiveKitVoiceOptions {
  onPrompt: (prompt: string, autoSubmit?: boolean) => void;
  onStatusMessage?: (message: string) => void;
  onAgentUnavailable?: () => void;
}

interface TokenResponse {
  token: string;
  url: string;
  roomName: string;
}

function parsePromptPayload(payload: Uint8Array): { prompt?: string; autoSubmit?: boolean } | null {
  try {
    const text = new TextDecoder().decode(payload);
    const data = JSON.parse(text) as { type?: string; prompt?: string; autoSubmit?: boolean };
    if (data.type === "purchase_prompt" && typeof data.prompt === "string") {
      return { prompt: data.prompt, autoSubmit: data.autoSubmit ?? true };
    }
    if (typeof data.prompt === "string") {
      return { prompt: data.prompt, autoSubmit: data.autoSubmit ?? true };
    }
    return null;
  } catch {
    return null;
  }
}

export function useLiveKitVoice({ onPrompt, onStatusMessage, onAgentUnavailable }: UseLiveKitVoiceOptions) {
  const roomRef = useRef<Room | null>(null);
  const agentJoinedRef = useRef(false);
  const agentTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [configured, setConfigured] = useState(false);
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/livekit/status", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { configured?: boolean }) => {
        if (!cancelled) setConfigured(Boolean(data.configured));
      })
      .catch(() => {
        if (!cancelled) setConfigured(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const clearAgentTimeout = useCallback(() => {
    if (agentTimeoutRef.current) {
      clearTimeout(agentTimeoutRef.current);
      agentTimeoutRef.current = null;
    }
  }, []);

  const disconnect = useCallback(async () => {
    clearAgentTimeout();
    agentJoinedRef.current = false;
    const room = roomRef.current;
    roomRef.current = null;
    if (room) {
      await room.disconnect();
    }
    setStatus("idle");
  }, [clearAgentTimeout]);

  useEffect(() => {
    return () => {
      void disconnect();
    };
  }, [disconnect]);

  const handleData = useCallback(
    (payload: Uint8Array) => {
      const parsed = parsePromptPayload(payload);
      if (!parsed?.prompt) return;
      onPrompt(parsed.prompt, parsed.autoSubmit);
      onStatusMessage?.("Voice agent captured your purchase request.");
      void disconnect();
    },
    [disconnect, onPrompt, onStatusMessage]
  );

  const connect = useCallback(async () => {
    if (status === "connecting" || status === "listening") return;

    setError(null);
    setStatus("connecting");
    onStatusMessage?.("Connecting to voice agent...");

    try {
      const tokenRes = await fetch("/api/livekit/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });

      if (!tokenRes.ok) {
        throw new Error("LiveKit token request failed");
      }

      const { token, url } = (await tokenRes.json()) as TokenResponse;
      const room = new Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;

      room.on(RoomEvent.DataReceived, (payload, _participant, _kind, topic) => {
        if (topic && topic !== PROMPT_TOPIC) return;
        handleData(payload);
      });

      room.on(RoomEvent.ParticipantConnected, (participant: RemoteParticipant) => {
        if (!participant.isAgent) return;
        agentJoinedRef.current = true;
        clearAgentTimeout();
        onStatusMessage?.("Voice agent joined. Say what you want to buy.");
      });

      room.on(RoomEvent.Disconnected, () => {
        if (roomRef.current === room) {
          roomRef.current = null;
          setStatus("idle");
        }
      });

      await room.connect(url, token, { autoSubscribe: true });
      await room.localParticipant.setMicrophoneEnabled(true);

      setStatus("listening");
      onStatusMessage?.("Listening… waiting for voice agent.");

      agentJoinedRef.current = false;
      clearAgentTimeout();
      agentTimeoutRef.current = setTimeout(() => {
        if (!agentJoinedRef.current && roomRef.current === room) {
          const message =
            "Voice agent not running. Falling back to browser speech — or start: cd services/voice-agent && python agent.py dev";
          setError(message);
          setStatus("error");
          onStatusMessage?.(message);
          onAgentUnavailable?.();
          void disconnect();
        }
      }, 6000);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Voice connection failed";
      setError(message);
      setStatus("error");
      onStatusMessage?.(message);
      onAgentUnavailable?.();
      await disconnect();
    }
  }, [clearAgentTimeout, disconnect, handleData, onAgentUnavailable, onStatusMessage, status]);

  const toggleVoice = useCallback(async () => {
    if (status === "listening" || status === "connecting") {
      await disconnect();
      return;
    }
    await connect();
  }, [connect, disconnect, status]);

  return {
    configured,
    status,
    error,
    isListening: status === "listening" || status === "connecting",
    toggleVoice,
    disconnect
  };
}
