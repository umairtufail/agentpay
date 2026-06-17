// AgentPay UI v2 — visual redesign, integration-compatible
"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { CircleAlert, X } from "lucide-react"
import { Header } from "@/components/header"
import { PromptComposer } from "@/components/prompt-composer"
import { MetricsStrip } from "@/components/metrics-strip"
import { DemoScenarios } from "@/components/demo-scenarios"
import { AgentTimeline } from "@/components/agent-timeline"
import { CatalogOptionsPanel } from "@/components/catalog-options-panel"
import { ReceiptPanel } from "@/components/receipt-panel"
import { GuardrailPanel } from "@/components/guardrail-panel"
import { useAgentStream } from "@/hooks/useAgentStream"
import { demoScenarios, defaultPrompt } from "@/lib/demo-data"
import type {
  AgentEvent,
  AgentMode,
  CatalogOption,
  DemoScenario,
  GuardrailSnapshot,
  PurchaseResponse,
} from "@/types"

const initialGuardrail: GuardrailSnapshot = {
  dailyLimit: 100,
  spentToday: 0,
  remaining: 100,
  isPaused: false,
  source: "demo",
  mode: "demo",
}

export default function Page() {
  // Orchestration state — preserved from the original contract.
  const [events, setEvents] = useState<AgentEvent[]>([])
  const [receipt, setReceipt] = useState<PurchaseResponse | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [guardrail, setGuardrail] = useState<GuardrailSnapshot>(initialGuardrail)
  const [mode, setMode] = useState<AgentMode>("demo")
  const [activeScenario, setActiveScenario] = useState<DemoScenario | null>(null)
  const [prompt, setPrompt] = useState(defaultPrompt)

  // Fetch the guardrail snapshot on mount.
  useEffect(() => {
    let cancelled = false
    fetch("/api/guardrail")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: GuardrailSnapshot | null) => {
        if (!cancelled && data) {
          setGuardrail(data)
          setMode(data.mode)
        }
      })
      .catch(() => {
        /* keep defaults */
      })
    return () => {
      cancelled = true
    }
  }, [])

  const { start } = useAgentStream({
    onEvent: (event) => {
      setEvents((prev) => [...prev, event])
      if (event.type === "guardrail" && event.data?.guardrailStatus === "approved") {
        // optimistic spend update reflected via receipt on complete
      }
    },
    onComplete: (purchase) => {
      setReceipt(purchase)
      setGuardrail((prev) => ({
        ...prev,
        spentToday: purchase.guardrail.spentToday,
        dailyLimit: purchase.guardrail.dailyLimit,
        remaining: purchase.guardrail.remaining,
      }))
      setIsProcessing(false)
    },
    onBrowseComplete: () => {
      setIsProcessing(false)
    },
    onBlocked: (reason) => {
      setBlocked(true)
      setErrorMessage(reason)
      setIsProcessing(false)
    },
    onError: (message) => {
      setErrorMessage(message)
      setIsProcessing(false)
    },
    onMode: (m) => setMode(m),
  })

  const runAgent = useCallback(
    (nextPrompt: string) => {
      if (isProcessing) return
      // Reset run state.
      setEvents([])
      setReceipt(null)
      setBlocked(false)
      setErrorMessage(null)
      setIsProcessing(true)
      setPrompt(nextPrompt)
      void start(nextPrompt)
    },
    [isProcessing, start],
  )

  const handleSelectScenario = useCallback(
    (scenario: DemoScenario) => {
      if (isProcessing) return
      setActiveScenario(scenario)
      runAgent(scenario.prompt)
    },
    [isProcessing, runAgent],
  )

  const handleSubmit = useCallback(
    (value: string) => {
      setActiveScenario(null)
      runAgent(value)
    },
    [runAgent],
  )

  const catalogBrowse = useMemo(() => {
    const complete = [...events]
      .reverse()
      .find((e) => e.type === "complete" && e.data?.browseOnly)
    if (!complete?.data?.catalogOptions) return null
    return {
      options: complete.data.catalogOptions,
      searchQuery: complete.data.searchQuery,
    }
  }, [events])

  const handleSelectCatalogOption = useCallback(
    (option: CatalogOption) => {
      const pricePart =
        option.price && Number(option.price) > 0
          ? ` for ${option.price} ${option.currency}`
          : ""
      runAgent(`Buy me ${option.name}${pricePart}`)
    },
    [runAgent],
  )

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header mode={mode} />

      <main>
        <PromptComposer
          initialPrompt={prompt}
          isProcessing={isProcessing}
          onSubmit={handleSubmit}
        />

        {/* Error banner */}
        <AnimatePresence>
          {errorMessage && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mx-auto max-w-6xl px-4 sm:px-6"
            >
              <div
                role="alert"
                className="mb-2 flex items-start gap-3 rounded-2xl border border-[color-mix(in_oklch,var(--accent-red)_40%,transparent)] bg-[color-mix(in_oklch,var(--accent-red)_10%,transparent)] px-4 py-3"
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-[var(--accent-red)]" aria-hidden="true" />
                <p className="flex-1 text-sm text-foreground">{errorMessage}</p>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  aria-label="Dismiss error"
                  className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="space-y-8 pb-20">
          <MetricsStrip />

          <DemoScenarios
            scenarios={demoScenarios}
            activeScenarioId={activeScenario?.id ?? null}
            isProcessing={isProcessing}
            onSelect={handleSelectScenario}
          />

          {/* Timeline + side panels */}
          <section className="mx-auto grid max-w-6xl gap-4 px-4 sm:px-6 lg:grid-cols-[1.4fr_1fr]">
            <AgentTimeline events={events} isProcessing={isProcessing} />

            <div className="flex flex-col gap-4">
              {catalogBrowse && !receipt ? (
                <CatalogOptionsPanel
                  options={catalogBrowse.options}
                  searchQuery={catalogBrowse.searchQuery}
                  isProcessing={isProcessing}
                  onSelect={handleSelectCatalogOption}
                />
              ) : (
                <ReceiptPanel receipt={receipt} />
              )}
              <GuardrailPanel
                spentToday={guardrail.spentToday}
                dailyLimit={guardrail.dailyLimit}
                blocked={blocked}
                source={guardrail.source}
              />
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-border/60 py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <p>AgentPay · Autonomous shopping with on-chain guardrails</p>
          <p>Bitrefill {"\u00d7"} Purchase 2026 · Base · USDC · x402</p>
        </div>
      </footer>
    </div>
  )
}
