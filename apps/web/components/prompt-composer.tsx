// AgentPay UI — "Funktional" redesign (Dieter Rams / Swiss typographic)
"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowRight, Loader2, Mic, MicOff } from "lucide-react"
import { useBrowserSpeech } from "@/hooks/useBrowserSpeech"
import { useLiveKitVoice } from "@/hooks/useLiveKitVoice"
import { looksLikeBrowseQuestion } from "@agentpay/agent-core"
import { cn } from "@/lib/utils"

interface PromptComposerProps {
  initialPrompt: string
  isProcessing: boolean
  onSubmit: (prompt: string) => void
  onVoiceStatus?: (message: string | null) => void
}

export function PromptComposer({
  initialPrompt,
  isProcessing,
  onSubmit,
  onVoiceStatus,
}: PromptComposerProps) {
  const [value, setValue] = useState(initialPrompt)
  const [voiceHint, setVoiceHint] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    setValue(initialPrompt)
  }, [initialPrompt])

  const handleVoicePrompt = useCallback(
    (text: string, autoSubmit = false) => {
      setValue(text)
      const hint = "Purchase prompt captured from voice."
      setVoiceHint(hint)
      onVoiceStatus?.(hint)
      if (autoSubmit && !isProcessing && !looksLikeBrowseQuestion(text)) {
        onSubmit(text)
      }
    },
    [isProcessing, onSubmit, onVoiceStatus],
  )

  const browserSpeech = useBrowserSpeech(
    (text) => {
      handleVoicePrompt(text, false)
    },
    (message) => {
      setVoiceHint(message)
      onVoiceStatus?.(message)
    },
  )

  const startBrowserSpeech = useCallback(() => {
    if (!browserSpeech.supported) return false
    const started = browserSpeech.start()
    if (started) {
      const hint = "Listening via browser speech — say your purchase request."
      setVoiceHint(hint)
      onVoiceStatus?.(hint)
    }
    return started
  }, [browserSpeech, onVoiceStatus])

  const liveKit = useLiveKitVoice({
    onPrompt: handleVoicePrompt,
    onStatusMessage: (message) => {
      setVoiceHint(message)
      onVoiceStatus?.(message)
    },
    onAgentUnavailable: startBrowserSpeech,
  })

  const autosize = () => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`
  }

  useEffect(autosize, [value])

  const submit = () => {
    const trimmed = value.trim()
    if (!trimmed || isProcessing) return
    onSubmit(trimmed)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  const listening =
    liveKit.isListening || browserSpeech.isListening

  const toggleVoice = async () => {
    if (isProcessing) return

    if (liveKit.isListening) {
      await liveKit.disconnect()
      return
    }
    if (browserSpeech.isListening) {
      browserSpeech.stop()
      return
    }

    const voiceMode = process.env.NEXT_PUBLIC_VOICE_MODE ?? "auto"

    if (voiceMode === "browser") {
      startBrowserSpeech()
      return
    }

    if (voiceMode === "livekit" && liveKit.configured) {
      await liveKit.toggleVoice()
      return
    }

    if (liveKit.configured) {
      await liveKit.toggleVoice()
      return
    }

    if (browserSpeech.supported) {
      startBrowserSpeech()
      return
    }

    const demo =
      "Get me a 10GB eSIM for Japan, under $30, pay with USDC on Base"
    handleVoicePrompt(demo, false)
  }

  const voiceLabel = listening
    ? liveKit.status === "connecting"
      ? "Connecting"
      : "Listening"
    : "Voice"

  const hintText =
    voiceHint ??
    liveKit.error ??
    (listening
      ? liveKit.configured && liveKit.isListening
        ? "Connecting to LiveKit voice agent…"
        : "Browser speech active — describe your purchase."
      : "Press Enter to run · Shift + Enter for a new line · Voice uses mic")

  return (
    <section className="relative overflow-hidden border-b border-foreground/15">
      <div className="absolute inset-0 grid-bg opacity-60" aria-hidden="true" />

      <div className="relative mx-auto max-w-6xl px-4 pt-16 pb-12 sm:px-6 sm:pt-20">
        <div className="flex items-center gap-3">
          <span className="label-mono text-primary">01 / Request</span>
          <span className="h-px flex-1 bg-foreground/15" aria-hidden="true" />
          <span className="label-mono text-muted-foreground">Autonomous shopping agent</span>
        </div>

        <div className="mt-8 grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-end">
          <div>
            <h1 className="text-balance text-5xl font-semibold leading-[0.95] tracking-tight sm:text-6xl">
              Buy anything
              <br />
              with a sentence.
            </h1>
            <p className="mt-5 max-w-md text-pretty leading-relaxed text-muted-foreground">
              Describe what you want. AgentPay searches Bitrefill, verifies your smart-contract
              spend guardrails, and pays gaslessly in USDC on Base — then returns the redemption
              code.
            </p>
          </div>

          <div className="lg:pb-1">
            <label className="label-mono text-muted-foreground" htmlFor="agent-prompt">
              Your instruction
            </label>
            <div
              className={cn(
                "mt-2 border bg-card transition-colors",
                listening
                  ? "border-[var(--accent-blue)]"
                  : "border-foreground/25 focus-within:border-primary",
              )}
            >
              <textarea
                id="agent-prompt"
                ref={textareaRef}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={2}
                disabled={isProcessing}
                placeholder="e.g. Get me a 10GB eSIM for Japan, under $30, pay with USDC on Base"
                aria-label="Describe your purchase request"
                className="max-h-[200px] min-h-[72px] w-full resize-none bg-transparent px-4 py-3 text-[15px] leading-relaxed text-foreground placeholder:text-muted-foreground/70 focus:outline-none disabled:opacity-60"
              />

              <div className="flex items-center justify-between border-t border-foreground/15 px-3 py-2">
                <button
                  type="button"
                  onClick={() => void toggleVoice()}
                  disabled={isProcessing}
                  aria-label={listening ? "Stop voice input" : "Use voice input"}
                  aria-pressed={listening}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2 py-1 transition-colors disabled:opacity-50",
                    listening
                      ? "text-[var(--accent-blue)]"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {listening ? (
                    <MicOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Mic className="size-4" aria-hidden="true" />
                  )}
                  <span className="label-mono">{voiceLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={submit}
                  disabled={isProcessing || !value.trim()}
                  aria-label="Run agent"
                  className="inline-flex items-center gap-2 bg-primary px-4 py-2 text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span className="label-mono">{isProcessing ? "Working" : "Run agent"}</span>
                  {isProcessing ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ArrowRight className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
              {hintText}
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
