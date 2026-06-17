// AgentPay UI — "Funktional" redesign (Dieter Rams / Swiss typographic)
"use client"

import { Globe, CreditCard, ShieldAlert, ArrowRight } from "lucide-react"
import { cn } from "@/lib/utils"
import type { DemoScenario } from "@/types"

interface DemoScenariosProps {
  scenarios: DemoScenario[]
  activeScenarioId: string | null
  isProcessing: boolean
  onSelect: (scenario: DemoScenario) => void
}

const iconByAccent = {
  emerald: Globe,
  blue: CreditCard,
  red: ShieldAlert,
} as const

export function DemoScenarios({
  scenarios,
  activeScenarioId,
  isProcessing,
  onSelect,
}: DemoScenariosProps) {
  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6" aria-label="Demo scenarios">
      <div className="flex items-center gap-3">
        <span className="label-mono text-primary">02 / Demos</span>
        <span className="h-px flex-1 bg-foreground/15" aria-hidden="true" />
        <span className="label-mono text-muted-foreground">No wallet or keys needed</span>
      </div>

      <div className="mt-4 grid border border-foreground/15 sm:grid-cols-3">
        {scenarios.map((s, i) => {
          const Icon = iconByAccent[s.accent]
          const isActive = activeScenarioId === s.id
          const isBlockDemo = s.accent === "red"
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelect(s)}
              disabled={isProcessing}
              aria-pressed={isActive}
              className={cn(
                "group relative flex flex-col p-5 text-left transition-colors",
                i > 0 && "border-t border-foreground/15 sm:border-l sm:border-t-0",
                "hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent",
                isActive &&
                  (isBlockDemo
                    ? "bg-[color-mix(in_oklch,var(--accent-red)_8%,transparent)]"
                    : "bg-secondary"),
              )}
            >
              {/* Active accent bar on the leading edge */}
              {isActive && (
                <span
                  className="absolute inset-y-0 left-0 w-1"
                  style={{
                    backgroundColor: isBlockDemo ? "var(--accent-red)" : "var(--primary)",
                  }}
                  aria-hidden="true"
                />
              )}

              <div className="flex items-center justify-between">
                <Icon
                  className={cn("size-5", isBlockDemo ? "text-[var(--accent-red)]" : "text-foreground")}
                  aria-hidden="true"
                />
                <span className="label-mono text-muted-foreground">{`0${i + 1}`}</span>
              </div>

              <p className="mt-4 text-sm font-semibold tracking-tight">{s.title}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{s.description}</p>

              <span
                className={cn(
                  "mt-4 inline-flex items-center gap-1.5",
                  isBlockDemo ? "text-[var(--accent-red)]" : "text-primary",
                )}
              >
                <span className="label-mono">Run scenario</span>
                <ArrowRight
                  className="size-3.5 transition-transform group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </span>

              <span className="label-mono mt-3 self-start border border-foreground/20 px-1.5 py-0.5 text-muted-foreground">
                {s.category}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
