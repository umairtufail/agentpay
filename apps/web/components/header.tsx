// AgentPay UI — "Funktional" redesign (Dieter Rams / Swiss typographic)
"use client"

import type { AgentMode } from "@/types"

interface HeaderProps {
  mode?: AgentMode
}

export function Header({ mode = "demo" }: HeaderProps) {
  const isLive = mode === "live"

  return (
    <header className="sticky top-0 z-40 border-b border-foreground/15 glass">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          {/* Bauhaus mark: square + circle, the primitives of geometric form. */}
          <div
            className="flex size-8 items-center justify-center border border-foreground bg-primary"
            aria-hidden="true"
          >
            <span className="block size-3 rounded-full bg-primary-foreground" />
          </div>
          <div className="leading-none">
            <p className="text-sm font-semibold tracking-tight">AgentPay</p>
            <p className="label-mono mt-1 text-muted-foreground">Prompt · Purchase · Receipt</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="label-mono hidden text-muted-foreground sm:inline">
            Bitrefill × Purchase {"\u2019"}26
          </span>
          <span className="hidden h-4 w-px bg-foreground/15 sm:block" aria-hidden="true" />
          <span
            className="inline-flex items-center gap-2 border border-foreground/20 bg-secondary px-2.5 py-1"
            aria-label={`Guardrails ${isLive ? "live" : "demo"} mode`}
          >
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-1.5 animate-ping rounded-full bg-[var(--accent-emerald)] opacity-60" />
              <span className="relative inline-flex size-1.5 rounded-full bg-[var(--accent-emerald)]" />
            </span>
            <span className="label-mono text-foreground">
              {isLive ? "Live" : "Demo"} · Guardrails on
            </span>
          </span>
        </div>
      </div>
    </header>
  )
}
