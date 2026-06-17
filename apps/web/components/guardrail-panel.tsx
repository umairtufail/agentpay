// AgentPay UI — "Funktional" redesign (Dieter Rams / Swiss typographic)
"use client"

import { motion } from "framer-motion"
import { ShieldCheck, ShieldAlert, CircleStop } from "lucide-react"
import { cn } from "@/lib/utils"

interface GuardrailPanelProps {
  spentToday: number
  dailyLimit: number
  blocked: boolean
  source?: "chain" | "demo"
}

export function GuardrailPanel({
  spentToday,
  dailyLimit,
  blocked,
  source = "demo",
}: GuardrailPanelProps) {
  const remaining = Math.max(dailyLimit - spentToday, 0)
  const pct = dailyLimit > 0 ? Math.min((spentToday / dailyLimit) * 100, 100) : 0

  const barColor = blocked
    ? "var(--accent-red)"
    : pct > 80
      ? "var(--accent-amber)"
      : "var(--accent-emerald)"

  return (
    <div
      className={cn(
        "border bg-card",
        blocked ? "border-[var(--accent-red)]" : "border-foreground/15",
      )}
    >
      <div className="flex items-center justify-between border-b border-foreground/15 px-5 py-4">
        <div className="flex items-center gap-2">
          {blocked ? (
            <ShieldAlert className="size-4 text-[var(--accent-red)]" aria-hidden="true" />
          ) : (
            <ShieldCheck className="size-4 text-foreground" aria-hidden="true" />
          )}
          <p className="text-sm font-semibold tracking-tight">Spend guardrails</p>
        </div>
        <span
          className={cn(
            "label-mono border px-1.5 py-0.5",
            source === "chain"
              ? "border-[var(--accent-emerald)] text-[var(--accent-emerald)]"
              : "border-foreground/20 text-muted-foreground",
          )}
        >
          {source === "chain" ? "On-chain" : "Demo policy"}
        </span>
      </div>

      <div className="px-5 py-4">
        {/* Spend meter */}
        <div className="flex items-end justify-between">
          <span className="label-mono text-muted-foreground">Spent today</span>
          <span className="font-mono text-sm">
            <span className="font-semibold text-foreground">${spentToday.toFixed(2)}</span>
            <span className="text-muted-foreground"> / ${dailyLimit.toFixed(2)}</span>
          </span>
        </div>
        <div
          className="mt-2 h-2 w-full overflow-hidden border border-foreground/15 bg-secondary"
          role="progressbar"
          aria-valuenow={Math.round(pct)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Daily spend used"
        >
          <motion.div
            className="h-full"
            style={{ backgroundColor: barColor }}
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.6, ease: "easeOut" }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between">
          <span className="label-mono text-muted-foreground">
            {pct >= 100 ? "Limit reached" : `${Math.round(pct)}% used`}
          </span>
          <span className="font-mono text-[11px] font-medium text-foreground">
            ${remaining.toFixed(2)} remaining
          </span>
        </div>

        {/* Blocked banner */}
        {blocked && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-4 flex items-start gap-2 border border-[var(--accent-red)] bg-[color-mix(in_oklch,var(--accent-red)_8%,transparent)] p-3"
          >
            <CircleStop className="mt-0.5 size-4 shrink-0 text-[var(--accent-red)]" aria-hidden="true" />
            <div>
              <p className="text-xs font-semibold text-[var(--accent-red)]">Purchase blocked</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                The request exceeded your daily limit. No payment was signed — your funds are safe.
              </p>
            </div>
          </motion.div>
        )}

        {/* Policy summary */}
        <dl className="mt-4 grid grid-cols-2 border border-foreground/15">
          <div className="p-3">
            <dt className="label-mono text-muted-foreground">Daily limit</dt>
            <dd className="mt-1 font-mono text-sm font-semibold">${dailyLimit.toFixed(0)}</dd>
          </div>
          <div className="border-l border-foreground/15 p-3">
            <dt className="label-mono text-muted-foreground">Per-tx cap</dt>
            <dd className="mt-1 font-mono text-sm font-semibold">${dailyLimit.toFixed(0)}</dd>
          </div>
        </dl>
      </div>
    </div>
  )
}
