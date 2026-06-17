import { Contract, JsonRpcProvider, encodeBytes32String, formatUnits } from "ethers";
import type { GuardrailSnapshot } from "@/types";
import { DEMO_DAILY_LIMIT, USDC_DECIMALS, getAgentMode, getServerConfig, hasOnChainGuardrail } from "./config";

const GUARDRAIL_ABI = [
  "function getAgentStatus(address agent) view returns (uint256 dailyLimit, uint256 spentToday, uint256 remaining, uint256 lastReset, bool isPaused)",
  "function isCategoryAllowed(address agent, bytes32 category) view returns (bool)"
];

const DEMO_ALLOWED_CATEGORIES = new Set([
  "esims",
  "gift-cards",
  "gaming",
  "food",
  "transportation",
  "entertainment",
  "travel",
]);

const CATEGORY_ALIASES: Record<string, string> = {
  esims: "esims",
  esim: "esims",
  "gift-cards": "gift-cards",
  "gift cards": "gift-cards",
  giftcards: "gift-cards",
  gifts: "gift-cards",
  gaming: "gaming",
  games: "gaming",
  "game-stores": "gaming",
  "in-game-currencies": "gaming",
  food: "food",
  "food-delivery": "food",
  restaurants: "food",
  transportation: "transportation",
  entertainment: "entertainment",
  streaming: "entertainment",
  "travel-sims": "esims",
  "travel sims": "esims",
  travel: "travel",
};

function resolveCategoryKey(category: string): string {
  const normalized = normalizeCategory(category);
  return CATEGORY_ALIASES[normalized] ?? normalized;
}

export function normalizeCategory(category: string): string {
  return category.trim().toLowerCase();
}

function demoSnapshot(spentToday = 0): GuardrailSnapshot {
  return {
    dailyLimit: DEMO_DAILY_LIMIT,
    spentToday,
    remaining: Math.max(DEMO_DAILY_LIMIT - spentToday, 0),
    isPaused: false,
    source: "demo",
    mode: getAgentMode()
  };
}

export async function readGuardrailSnapshot(): Promise<GuardrailSnapshot> {
  const config = getServerConfig();

  if (!hasOnChainGuardrail(config)) {
    return demoSnapshot();
  }

  try {
    const provider = new JsonRpcProvider(config.guardrailRpcUrl);
    const contract = new Contract(config.guardrailAddress as string, GUARDRAIL_ABI, provider);
    const status = await contract.getAgentStatus(config.agentAddress as string);

    const dailyLimit = Number(formatUnits(status[0], USDC_DECIMALS));
    const spentToday = Number(formatUnits(status[1], USDC_DECIMALS));
    const remaining = Number(formatUnits(status[2], USDC_DECIMALS));

    return {
      dailyLimit,
      spentToday,
      remaining,
      isPaused: Boolean(status[4]),
      source: "chain",
      mode: getAgentMode(config)
    };
  } catch {
    return demoSnapshot();
  }
}

async function isCategoryAllowed(category: string): Promise<boolean> {
  const config = getServerConfig();
  const resolved = resolveCategoryKey(category);

  if (!hasOnChainGuardrail(config)) {
    return DEMO_ALLOWED_CATEGORIES.has(resolved);
  }

  try {
    const provider = new JsonRpcProvider(config.guardrailRpcUrl);
    const contract = new Contract(config.guardrailAddress as string, GUARDRAIL_ABI, provider);
    const onChainKey = resolved;
    return Boolean(await contract.isCategoryAllowed(config.agentAddress as string, encodeBytes32String(onChainKey)));
  } catch {
    return DEMO_ALLOWED_CATEGORIES.has(resolved);
  }
}

export interface GuardrailDecision {
  approved: boolean;
  reason: string;
  snapshot: GuardrailSnapshot;
  projectedSpentToday: number;
}

export async function evaluateGuardrail(amount: number, category: string): Promise<GuardrailDecision> {
  const snapshot = await readGuardrailSnapshot();

  if (snapshot.isPaused) {
    return { approved: false, reason: "Agent paused", snapshot, projectedSpentToday: snapshot.spentToday };
  }

  const categoryAllowed = await isCategoryAllowed(category);
  if (!categoryAllowed) {
    return { approved: false, reason: "Category not allowed", snapshot, projectedSpentToday: snapshot.spentToday };
  }

  if (amount > snapshot.remaining) {
    return { approved: false, reason: "Daily limit exceeded", snapshot, projectedSpentToday: snapshot.spentToday };
  }

  return {
    approved: true,
    reason: "Within limit",
    snapshot,
    projectedSpentToday: snapshot.spentToday + amount
  };
}
