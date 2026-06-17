// AgentPay UI — "Funktional" redesign (Dieter Rams / Swiss typographic)
"use client"

import { AnimatePresence, motion } from "framer-motion"
import {
  BrainCircuit,
  Search,
  ShieldCheck,
  CreditCard,
  CircleCheck,
  CircleAlert,
  Activity,
  Loader2,
} from "lucide-react"
import type { AgentEvent, AgentEventType } from "@/types"
import { accentStyles, eventAccent } from "@/lib/accents"
import { cn } from "@/lib/utils"

interface AgentTimelineProps {
  events: AgentEvent[]
  isProcessing: boolean
}

const iconByType: Record<AgentEventType, typeof BrainCircuit> = {
  thinking: BrainCircuit,
  searching: Search,
  guardrail: ShieldCheck,
  payment: CreditCard,
  complete: CircleCheck,
  error: CircleAlert,
}

function formatTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
  } catch {
    return ""
  }
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center border border-dashed border-foreground/20 px-6 py-14 text-center">
      <div className="flex size-11 items-center justify-center border border-foreground/20 bg-secondary">
        <Activity className="size-5 text-muted-foreground" aria-hidden="true" />
      </div>
      <p className="mt-4 text-sm font-medium">The agent is idle</p>
      <p className="mt-1 max-w-xs text-pretty text-xs leading-relaxed text-muted-foreground">
        Run a demo scenario or type a request above to watch the agent think, search, check
        guardrails, and pay — live.
      </p>
    </div>
  )
}

export function AgentTimeline({ events, isProcessing }: AgentTimelineProps) {
  const hasEvents = events.length > 0

  return (
    <div className="flex h-full flex-col border border-foreground/15 bg-card">
      <div className="flex items-center justify-between border-b border-foreground/15 px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="label-mono text-primary">03</span>
          <h2 className="text-sm font-semibold tracking-tight">Agent activity</h2>
        </div>
        {isProcessing ? (
          <span className="inline-flex items-center gap-1.5 border border-[var(--accent-blue)] px-2 py-1 text-[var(--accent-blue)]">
            <Loader2 className="size-3 animate-spin" aria-hidden="true" />
            <span className="label-mono">Working</span>
          </span>
        ) : (
          <span className="label-mono text-muted-foreground">
            {hasEvents ? `${events.length} steps` : "Idle"}
          </span>
        )}
      </div>

      <div className="max-h-[520px] min-h-[300px] flex-1 overflow-y-auto px-5 py-5">
        {!hasEvents ? (
          <EmptyState />
        ) : (
          <ol className="relative">
            <AnimatePresence initial={false}>
              {events.map((event, index) => {
                const accent = eventAccent[event.type]
                const a = accentStyles[accent]
                const Icon = iconByType[event.type]
                const isLast = index === events.length - 1
                const showConnectorPulse = isProcessing && isLast

                return (
                  <motion.li
                    key={event.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.28, ease: "easeOut" }}
                    className="relative flex gap-4 pb-5 last:pb-0"
                  >
                    {/* connector line */}
                    {!isLast && (
                      <span
                        className="absolute left-4 top-9 h-[calc(100%-1.5rem)] w-px bg-foreground/15"
                        aria-hidden="true"
                      />
                    )}

                    <div
                      className={cn(
                        "relative z-10 flex size-8 shrink-0 items-center justify-center border bg-card",
                        a.border,
                        showConnectorPulse && "pulse-ring",
                      )}
                    >
                      <Icon className={cn("size-4", a.text)} aria-hidden="true" />
                    </div>

                    <div className="flex-1 pt-0.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-sm font-medium leading-tight">{event.title}</p>
                        <time className="label-mono shrink-0 text-muted-foreground">
                          {formatTime(event.timestamp)}
                        </time>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {event.message}
                      </p>

                      {/* contextual chips */}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {event.data?.amount && (
                          <span className="border border-foreground/20 bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                            {"$"}
                            {event.data.amount}
                          </span>
                        )}
                        {event.data?.guardrailStatus && (
                          <span
                            className={cn(
                              "border px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide",
                              event.data.guardrailStatus === "approved"
                                ? `${accentStyles.emerald.border} ${accentStyles.emerald.text}`
                                : `${accentStyles.red.border} ${accentStyles.red.text}`,
                            )}
                          >
                            {event.data.guardrailStatus === "approved" ? "Approved" : "Blocked"}
                          </span>
                        )}
                        {event.data?.catalogOptions && event.data.catalogOptions.length > 0 && (
                          <span className="border border-[var(--accent-emerald)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent-emerald)]">
                            {event.data.catalogOptions.length} products → pick in panel
                          </span>
                        )}
                        {event.data?.txHash && (
                          <span className="max-w-[200px] truncate border border-foreground/20 bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {event.data.txHash}
                          </span>
                        )}
                      </div>
                    </div>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ol>
        )}
      </div>
    </div>
  )
}
