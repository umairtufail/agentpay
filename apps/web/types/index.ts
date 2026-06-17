// AgentPay UI v2 — visual redesign, integration-compatible

export type AgentEventType =
  | "thinking"
  | "searching"
  | "guardrail"
  | "payment"
  | "complete"
  | "error"

export type AgentMode = "live" | "demo"
export type GuardrailStatus = "approved" | "blocked"

export interface Product {
  id?: string
  name: string
  description?: string
  price?: string
  category?: string
  provider?: string
  region?: string
}

export interface CatalogOption {
  id: string
  name: string
  category: string
  price?: string
  currency: string
}

export interface AgentEvent {
  id: string
  type: AgentEventType
  title: string
  message: string
  timestamp: string
  data?: {
    amount?: string
    product?: Product
    txHash?: string
    receipt?: string
    guardrailStatus?: GuardrailStatus
    reason?: string
    mode?: AgentMode
    purchase?: PurchaseResponse // present on purchase "complete"
    browseOnly?: boolean // catalog browse — no payment
    catalogOptions?: CatalogOption[]
    searchQuery?: string
  }
}

export interface PurchaseResponse {
  success: boolean
  product: Product
  payment: { amount: string; token: string; chain: string; txHash: string }
  receipt: { code: string; instructions: string; qrLabel: string }
  guardrail: { dailyLimit: number; spentToday: number; remaining: number }
}

export interface GuardrailSnapshot {
  dailyLimit: number
  spentToday: number
  remaining: number
  isPaused: boolean
  source: "chain" | "demo"
  mode: AgentMode
}

export interface DemoScenario {
  id: string
  title: string
  description: string
  prompt: string
  category: string
  accent: "blue" | "emerald" | "red"
}
