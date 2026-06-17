// AgentPay UI — shared accent + agent-event styling tokens (Funktional theme).

import type { AgentEventType } from "@/types"

export type Accent = "emerald" | "blue" | "red" | "purple" | "amber"

interface AccentStyle {
  text: string
  bg: string
  border: string
  ring: string
  dot: string
}

export const accentStyles: Record<Accent, AccentStyle> = {
  emerald: {
    text: "text-[var(--accent-emerald)]",
    bg: "bg-[color-mix(in_oklch,var(--accent-emerald)_10%,transparent)]",
    border: "border-[color-mix(in_oklch,var(--accent-emerald)_45%,transparent)]",
    ring: "shadow-[inset_0_0_0_1px_var(--accent-emerald)]",
    dot: "bg-[var(--accent-emerald)]",
  },
  blue: {
    text: "text-[var(--accent-blue)]",
    bg: "bg-[color-mix(in_oklch,var(--accent-blue)_10%,transparent)]",
    border: "border-[color-mix(in_oklch,var(--accent-blue)_45%,transparent)]",
    ring: "shadow-[inset_0_0_0_1px_var(--accent-blue)]",
    dot: "bg-[var(--accent-blue)]",
  },
  purple: {
    text: "text-[var(--accent-purple)]",
    bg: "bg-[color-mix(in_oklch,var(--accent-purple)_10%,transparent)]",
    border: "border-[color-mix(in_oklch,var(--accent-purple)_45%,transparent)]",
    ring: "shadow-[inset_0_0_0_1px_var(--accent-purple)]",
    dot: "bg-[var(--accent-purple)]",
  },
  red: {
    text: "text-[var(--accent-red)]",
    bg: "bg-[color-mix(in_oklch,var(--accent-red)_10%,transparent)]",
    border: "border-[color-mix(in_oklch,var(--accent-red)_45%,transparent)]",
    ring: "shadow-[inset_0_0_0_1px_var(--accent-red)]",
    dot: "bg-[var(--accent-red)]",
  },
  amber: {
    text: "text-[var(--accent-amber)]",
    bg: "bg-[color-mix(in_oklch,var(--accent-amber)_10%,transparent)]",
    border: "border-[color-mix(in_oklch,var(--accent-amber)_45%,transparent)]",
    ring: "shadow-[inset_0_0_0_1px_var(--accent-amber)]",
    dot: "bg-[var(--accent-amber)]",
  },
}

// Maps each agent event type to its semantic accent.
export const eventAccent: Record<AgentEventType, Accent> = {
  thinking: "amber",
  searching: "blue",
  guardrail: "purple",
  payment: "emerald",
  complete: "emerald",
  error: "red",
}
