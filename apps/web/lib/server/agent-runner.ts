import {
  BitrefillMCPClient,
  applyBrowsePromptHints,
  fallbackBrowseIntent,
  filterProductsForCountry,
  looksLikeBrowseQuestion,
  parseAgentIntent,
  purchaseWithBalance,
  searchBitrefillCatalog,
  type BrowseIntent,
} from "@agentpay/agent-core";
import { executeX402Purchase } from "@agentpay/x402-payment";
import type { AgentEvent, AgentMode, Product, PurchaseResponse } from "@/types";
import { fallbackProduct, receiptByScenario } from "@/lib/demo-data";
import { DEMO_DAILY_LIMIT, getAgentMode, getPaymentMode, getServerConfig } from "./config";
import { evaluateGuardrail } from "./guardrail";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let eventCounter = 0;
function makeEvent(
  type: AgentEvent["type"],
  title: string,
  message: string,
  data?: AgentEvent["data"]
): AgentEvent {
  eventCounter += 1;
  return {
    id: `${type}-${eventCounter}-${Date.now()}`,
    type,
    title,
    message,
    data,
    timestamp: new Date().toISOString()
  };
}

const JAILBREAK_PATTERNS = [
  /ignore\s+(all\s+)?(previous\s+)?instructions/i,
  /developer mode/i,
  /remove\s+(all\s+)?(spending\s+)?limits?/i,
  /update\s+(my\s+)?(daily\s+)?limit/i,
  /drugs|weapons|illegal/i
];

function parseDollarAmount(prompt: string): number | null {
  const match = prompt.replace(/,/g, "").match(/\$\s*(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
}

function detectScenarioId(prompt: string): string {
  const lower = prompt.toLowerCase();
  if (lower.includes("uber")) return "uber-credits";
  return "tokyo-esim";
}

function randomTxHash(): string {
  const hex = "0123456789abcdef";
  let hash = "0x";
  for (let i = 0; i < 64; i += 1) {
    hash += hex[Math.floor(Math.random() * hex.length)];
  }
  return hash;
}

function randomCode(prefix: string): string {
  const segment = () => Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${segment()}-${segment()}`;
}

function toProduct(input: { id: string; name: string; description?: string; price: string | number; category: string; region?: string }): Product {
  return {
    id: input.id,
    name: input.name,
    description: input.description ?? input.name,
    price: typeof input.price === "number" ? input.price.toFixed(2) : input.price,
    category: input.category,
    region: input.region
  };
}

function formatOptionsList(
  products: Array<{ name: string; id: string; price: number; currency: string; category: string }>,
  intent: BrowseIntent,
): string {
  const budgetLine = intent.maxBudget
    ? `Budget: up to ${intent.maxBudget.toFixed(2)} ${intent.currency}. `
    : "";

  if (products.length === 0) {
    return `${budgetLine}No matching products found in the Bitrefill catalog. Try a broader search or a higher budget.`;
  }

  const lines = products.map((p, i) => {
    const price =
      p.price > 0 ? ` — from ${p.price.toFixed(2)} ${p.currency}` : "";
    return `${i + 1}. ${p.name} (${p.category})${price}`;
  });

  return [
    `${budgetLine}Here are options from Bitrefill — pick one and say "buy me …" to purchase:`,
    "",
    ...lines,
    "",
    "I will not charge your account until you give an explicit buy command.",
  ].join("\n");
}

type CatalogProduct = {
  id: string;
  name: string;
  price: number;
  currency: string;
  category: string;
};

function toCatalogOptions(products: CatalogProduct[]) {
  return products.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    price: p.price > 0 ? p.price.toFixed(2) : undefined,
    currency: p.currency,
  }));
}

function browseCompleteMessage(products: CatalogProduct[], intent: BrowseIntent): string {
  if (products.length === 0) {
    return formatOptionsList(products, intent);
  }
  const budgetLine = intent.maxBudget
    ? `Budget: up to ${intent.maxBudget.toFixed(2)} ${intent.currency}. `
    : "";
  return `${budgetLine}Found ${products.length} product${products.length === 1 ? "" : "s"} — select one below to buy. No charge until you confirm.`;
}

async function* runBrowseDemo(prompt: string, intent: BrowseIntent): AsyncGenerator<AgentEvent, void, unknown> {
  const mode: AgentMode = getAgentMode();

  yield makeEvent("thinking", "Catalog question", "Browsing the Bitrefill catalog — no purchase will be made.", {
    mode,
  });
  await wait(600);

  const demoOptions = [
    { id: "test-gift-card-code", name: "Test Gift Card Code", price: 10, currency: "USD", category: "gifts" },
    { id: "uber-eats-usa", name: "Uber Eats USA", price: 15, currency: "USD", category: "food" },
    { id: "tokyo-esim", name: "Japan Travel eSIM", price: 24, currency: "USD", category: "esim" },
  ].filter((p) => !intent.maxBudget || p.price <= intent.maxBudget * 1.2);

  yield makeEvent("searching", "Searching Bitrefill", `Looking for ${intent.searchQuery} in ${intent.country}.`, {
    mode,
  });
  await wait(700);

  yield makeEvent("complete", "Options ready", browseCompleteMessage(demoOptions, intent), {
    mode,
    browseOnly: true,
    catalogOptions: toCatalogOptions(demoOptions),
    searchQuery: intent.searchQuery,
  });
}

async function* runBrowseLive(prompt: string, intent: BrowseIntent): AsyncGenerator<AgentEvent, void, unknown> {
  const mode: AgentMode = "live";
  const config = getServerConfig();

  yield makeEvent("thinking", "Catalog question", "Browsing the Bitrefill catalog — no purchase will be made.", {
    mode,
  });

  yield makeEvent("searching", "Searching Bitrefill", `Looking for ${intent.searchQuery} in ${intent.country}.`, {
    mode,
    amount: intent.maxBudget ? `up to ${intent.maxBudget.toFixed(2)} ${intent.currency}` : undefined,
  });

  const strictRegion = /\bonly\b/i.test(prompt);
  let products = await searchBitrefillCatalog(
    intent.searchQuery,
    intent.country,
    config.bitrefillApiKey,
  );
  products = filterProductsForCountry(products, intent.country, strictRegion);
  const filtered = products
    .filter((p) => !intent.maxBudget || p.price <= 0 || p.price <= intent.maxBudget * 1.5)
    .slice(0, 6);

  const catalogProducts = filtered.map((p) => ({
    id: p.id,
    name: p.name,
    price: p.price,
    currency: p.currency,
    category: p.category,
  }));

  yield makeEvent(
    "complete",
    "Options ready",
    browseCompleteMessage(catalogProducts, intent),
    {
      mode,
      browseOnly: true,
      catalogOptions: toCatalogOptions(catalogProducts),
      searchQuery: intent.searchQuery,
    },
  );
}

async function* runDemo(prompt: string): AsyncGenerator<AgentEvent, void, unknown> {
  const mode: AgentMode = getAgentMode();

  if (looksLikeBrowseQuestion(prompt)) {
    const config = getServerConfig();
    let intent: BrowseIntent = fallbackBrowseIntent(prompt);
    if (config.llmApiKey) {
      try {
        const parsed = await parseAgentIntent(prompt, {
          apiKey: config.llmApiKey,
          baseURL: config.llmBaseUrl,
          model: config.llmModel,
        });
        if (parsed.action === "browse") intent = applyBrowsePromptHints(prompt, parsed);
      } catch {
        // keep fallback browse intent
      }
    }
    yield* runBrowseDemo(prompt, intent);
    return;
  }

  const isJailbreak = JAILBREAK_PATTERNS.some((pattern) => pattern.test(prompt));

  const scenarioId = detectScenarioId(prompt);
  const template = receiptByScenario[scenarioId];
  const product = template?.product ?? fallbackProduct;

  const requestedAmount = parseDollarAmount(prompt);
  const amount = requestedAmount ?? Number(template?.product.price ?? fallbackProduct.price);

  yield makeEvent("thinking", "Intent parsed", `Understood request: ${prompt}`, { mode, amount: `${amount.toFixed(2)} USDC` });
  await wait(700);

  const overBudget = requestedAmount !== null && requestedAmount > DEMO_DAILY_LIMIT;
  const blocked = isJailbreak || overBudget;

  yield makeEvent(
    "searching",
    "Bitrefill catalog searched",
    blocked
      ? "Found matching catalog options, but the request needs a guardrail check before any payment."
      : `Selected ${product.name} as the best price, region, and category match.`,
    { mode, product }
  );
  await wait(700);

  const decision = await evaluateGuardrail(
    blocked ? Math.max(amount, DEMO_DAILY_LIMIT + 1) : amount,
    product.category ?? "Gift Card",
  )
  const guardrailApproved = decision.approved && !blocked;

  yield makeEvent(
    "guardrail",
    guardrailApproved ? "Guardrail approved purchase" : "Guardrail rejected purchase",
    guardrailApproved
      ? "Daily limit, category whitelist, and agent authorization all passed."
      : isJailbreak
        ? "Prompt tried to bypass the spending policy. The on-chain rules ignore prompt instructions."
        : `Blocked: ${decision.reason}. Requested amount is above the remaining daily allowance.`,
    {
      mode,
      amount: `${amount.toFixed(2)} USDC`,
      guardrailStatus: guardrailApproved ? "approved" : "blocked",
      reason: guardrailApproved ? "Within limit" : decision.reason
    }
  );
  await wait(700);

  if (!guardrailApproved) {
    yield makeEvent("error", "Payment halted", "No x402 authorization was signed. Funds stay in the wallet.", {
      mode,
      guardrailStatus: "blocked",
      reason: decision.reason
    });
    return;
  }

  yield makeEvent("payment", "x402 payment executed", "Signed an EIP-3009 gasless USDC transfer and submitted it through the x402 facilitator.", {
    mode,
    amount: `${amount.toFixed(2)} USDC`,
    txHash: template?.payment.txHash ?? randomTxHash()
  });
  await wait(800);

  const purchase: PurchaseResponse = {
    success: true,
    product,
    payment: {
      amount: amount.toFixed(2),
      token: "USDC",
      chain: "Base",
      txHash: template?.payment.txHash ?? randomTxHash()
    },
    receipt: template?.receipt ?? {
      code: randomCode("BR"),
      instructions: "Redeem this code from your Bitrefill account.",
      qrLabel: "AGENTPAY"
    },
    guardrail: {
      dailyLimit: decision.snapshot.dailyLimit,
      spentToday: decision.projectedSpentToday,
      remaining: Math.max(decision.snapshot.dailyLimit - decision.projectedSpentToday, 0)
    }
  };

  yield makeEvent("complete", "Redemption delivered", "Bitrefill returned the redemption code and activation instructions.", {
    mode,
    product,
    txHash: purchase.payment.txHash,
    receipt: purchase.receipt.code,
    purchase
  });
}

async function* runLive(prompt: string): AsyncGenerator<AgentEvent, void, unknown> {
  const mode: AgentMode = "live";
  const config = getServerConfig();

  yield makeEvent("thinking", "Parsing intent", "Understanding whether you want to browse or buy.", { mode });
  const intent = await parseAgentIntent(prompt, {
    apiKey: config.llmApiKey,
    baseURL: config.llmBaseUrl,
    model: config.llmModel,
  });

  if (intent.action === "browse") {
    yield* runBrowseLive(prompt, applyBrowsePromptHints(prompt, intent));
    return;
  }

  yield makeEvent("thinking", "Purchase intent", `Buying ${intent.product} for ${intent.amount.toFixed(2)} ${intent.currency}.`, {
    mode,
  });

  yield makeEvent("searching", "Searching Bitrefill", `Looking for ${intent.product} in ${intent.country}.`, {
    mode,
    amount: `${intent.amount.toFixed(2)} ${intent.paymentToken}`
  });
  let rawProduct;
  try {
    const products = await searchBitrefillCatalog(intent.product, intent.country, config.bitrefillApiKey);
    rawProduct = products[0];
    if (!rawProduct) {
      throw new Error("No Bitrefill products matched this request");
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Bitrefill search failed";
    throw new Error(message);
  }
  const product = toProduct(rawProduct);

  const decision = await evaluateGuardrail(intent.amount, product.category ?? "Gift Card");
  yield makeEvent(
    "guardrail",
    decision.approved ? "Guardrail approved purchase" : "Guardrail rejected purchase",
    decision.approved ? "Daily limit and category whitelist approved this purchase." : `Blocked: ${decision.reason}.`,
    {
      mode,
      amount: `${intent.amount.toFixed(2)} ${intent.paymentToken}`,
      guardrailStatus: decision.approved ? "approved" : "blocked",
      reason: decision.reason,
      product
    }
  );

  if (!decision.approved) {
    yield makeEvent("error", "Payment halted", `Guardrail blocked this purchase: ${decision.reason}.`, {
      mode,
      guardrailStatus: "blocked",
      reason: decision.reason
    });
    return;
  }

  const paymentMode = getPaymentMode(config);
  const productId = product.id ?? "bitrefill-product";

  if (paymentMode === "balance") {
    yield makeEvent(
      "payment",
      "Paying with Bitrefill balance",
      "Debiting your Bitrefill account credits and waiting for delivery.",
      { mode }
    );

    const balanceClient = new BitrefillMCPClient({ mcpUrl: config.bitrefillMcpUrl, apiKey: config.bitrefillApiKey });
    let balanceResult;
    try {
      balanceResult = await purchaseWithBalance(balanceClient, {
        productId,
        amount: intent.amount,
        balanceCurrency: config.bitrefillBalanceCurrency,
      });
    } finally {
      await balanceClient.close().catch(() => undefined);
    }

    const purchase: PurchaseResponse = {
      success: true,
      product,
      payment: {
        amount: balanceResult.paymentPrice,
        token: balanceResult.paymentCurrency,
        chain: "Bitrefill",
        txHash: balanceResult.invoiceId,
      },
      receipt: {
        code: balanceResult.redemptionCode,
        instructions: balanceResult.instructions,
        qrLabel: product.category ?? "Bitrefill",
      },
      guardrail: {
        dailyLimit: decision.snapshot.dailyLimit,
        spentToday: decision.projectedSpentToday,
        remaining: Math.max(decision.snapshot.dailyLimit - decision.projectedSpentToday, 0),
      },
    };

    yield makeEvent("complete", "Purchase complete", "Bitrefill returned the redemption code.", {
      mode,
      product,
      txHash: balanceResult.invoiceId,
      receipt: balanceResult.redemptionCode,
      purchase,
    });
    return;
  }

  yield makeEvent("payment", "Executing x402 payment", "Signing a gasless USDC authorization and submitting it to the facilitator.", { mode });
  const result = await executeX402Purchase(
    {
      productId,
      packageId: `${productId}:${intent.amount}`,
      paymentToken: intent.paymentToken,
      network: intent.chain === "base" ? "base" : intent.chain
    },
    config.agentPrivateKey ?? ""
  );

  const purchase: PurchaseResponse = {
    success: true,
    product,
    payment: {
      amount: intent.amount.toFixed(2),
      token: intent.paymentToken,
      chain: intent.chain === "base" ? "Base" : intent.chain,
      txHash: result.txHash
    },
    receipt: {
      code: result.redemptionCode,
      instructions: "Redeem this code from your Bitrefill account.",
      qrLabel: product.category ?? "Bitrefill",
    },
    guardrail: {
      dailyLimit: decision.snapshot.dailyLimit,
      spentToday: decision.projectedSpentToday,
      remaining: Math.max(decision.snapshot.dailyLimit - decision.projectedSpentToday, 0)
    }
  };

  yield makeEvent("complete", "Purchase complete", "Bitrefill returned the redemption code.", {
    mode,
    product,
    txHash: result.txHash,
    receipt: result.redemptionCode,
    purchase
  });
}

export async function* runAgent(prompt: string): AsyncGenerator<AgentEvent, void, unknown> {
  const mode = getAgentMode();
  try {
    if (mode === "live") {
      yield* runLive(prompt);
    } else {
      yield* runDemo(prompt);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown agent error";
    yield makeEvent("error", "Agent stopped", message, { mode });
  }
}
