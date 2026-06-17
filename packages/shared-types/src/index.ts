export type AgentEventType =
  | "thinking"
  | "searching"
  | "guardrail"
  | "payment"
  | "complete"
  | "error";

export type GuardrailStatus = "approved" | "blocked";

export type AgentMode = "live" | "demo";

export interface Product {
  id: string;
  name: string;
  description: string;
  price: string;
  category: string;
  region?: string;
}

export interface AgentEvent {
  id: string;
  type: AgentEventType;
  title: string;
  message: string;
  timestamp: string;
  data?: {
    amount?: string;
    product?: Product;
    txHash?: string;
    receipt?: string;
    guardrailStatus?: GuardrailStatus;
    reason?: string;
    mode?: AgentMode;
    purchase?: PurchaseResponse;
  };
}

export interface GuardrailSnapshot {
  dailyLimit: number;
  spentToday: number;
  remaining: number;
  isPaused: boolean;
  source: "chain" | "demo";
  mode: AgentMode;
}

export interface PurchaseIntent {
  product: string;
  amount: number;
  currency: string;
  country: string;
  chain: string;
  paymentToken: string;
}

export interface PurchaseResponse {
  success: boolean;
  product: Product;
  payment: {
    amount: string;
    token: string;
    chain: string;
    txHash: string;
  };
  receipt: {
    code: string;
    instructions: string;
    qrLabel?: string;
  };
  guardrail: {
    dailyLimit: number;
    spentToday: number;
    remaining: number;
  };
}
