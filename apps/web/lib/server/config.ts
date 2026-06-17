import type { AgentMode } from "@/types";

export type PaymentMode = "balance" | "x402";

export interface ServerConfig {
  llmApiKey?: string;
  llmBaseUrl?: string;
  llmModel?: string;
  agentPrivateKey?: string;
  bitrefillApiKey?: string;
  bitrefillMcpUrl?: string;
  bitrefillBalanceCurrency?: string;
  paymentMode: PaymentMode;
  guardrailAddress?: string;
  guardrailRpcUrl?: string;
  agentAddress?: string;
}

const DEEPSEEK_BASE_URL = "https://api.deepseek.com";

export function getPaymentMode(config?: Pick<ServerConfig, "agentPrivateKey" | "paymentMode">): PaymentMode {
  const resolved = config ?? getServerConfig();
  if (resolved.paymentMode === "x402" && resolved.agentPrivateKey) return "x402";
  return "balance";
}

export function getServerConfig(): ServerConfig {
  const deepSeekKey = process.env.DEEPSEEK_API_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;
  const paymentMode =
    process.env.BITREFILL_PAYMENT_METHOD === "x402" ? "x402" : "balance";

  return {
    llmApiKey: deepSeekKey ?? openAiKey,
    llmBaseUrl: process.env.DEEPSEEK_BASE_URL ?? (deepSeekKey ? DEEPSEEK_BASE_URL : undefined),
    llmModel: process.env.LLM_MODEL ?? (deepSeekKey || !openAiKey ? "deepseek-chat" : "gpt-4o-mini"),
    agentPrivateKey: process.env.AGENT_PRIVATE_KEY,
    bitrefillApiKey: process.env.BITREFILL_API_KEY,
    bitrefillMcpUrl: process.env.BITREFILL_MCP_URL,
    bitrefillBalanceCurrency: process.env.BITREFILL_BALANCE_CURRENCY,
    paymentMode,
    guardrailAddress: process.env.GUARDRAIL_ADDRESS,
    guardrailRpcUrl: process.env.GUARDRAIL_RPC_URL ?? process.env.BASE_SEPOLIA_RPC,
    agentAddress: process.env.AGENT_ADDRESS
  };
}

export function getAgentMode(config = getServerConfig()): AgentMode {
  const hasLlm = Boolean(config.llmApiKey);
  const hasBitrefill = Boolean(config.bitrefillApiKey);
  if (!hasLlm || !hasBitrefill) return "demo";

  if (getPaymentMode(config) === "x402" && !config.agentPrivateKey) return "demo";
  return "live";
}

export function hasOnChainGuardrail(config = getServerConfig()): boolean {
  return Boolean(config.guardrailAddress && config.guardrailRpcUrl && config.agentAddress);
}

export const DEMO_DAILY_LIMIT = 100;
export const USDC_DECIMALS = 6;
