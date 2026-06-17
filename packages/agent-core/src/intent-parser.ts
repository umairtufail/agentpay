import OpenAI from "openai";
import { z } from "zod";

const DEFAULT_BASE_URL = "https://api.deepseek.com";
const DEFAULT_MODEL = "deepseek-chat";

const PurchaseIntentSchema = z.object({
  action: z.literal("purchase"),
  product: z.string().min(1),
  amount: z.number().positive(),
  currency: z.string().default("USD"),
  country: z.string().default("US"),
  chain: z.string().default("base"),
  paymentToken: z.string().default("USDC"),
});

const BrowseIntentSchema = z.object({
  action: z.literal("browse"),
  searchQuery: z.string().min(1),
  maxBudget: z.number().positive().optional(),
  currency: z.string().default("USD"),
  country: z.string().default("US"),
});

const AgentIntentSchema = z.discriminatedUnion("action", [PurchaseIntentSchema, BrowseIntentSchema]);

export type PurchaseIntent = z.infer<typeof PurchaseIntentSchema>;
export type BrowseIntent = z.infer<typeof BrowseIntentSchema>;
export type AgentIntent = z.infer<typeof AgentIntentSchema>;

export interface ParseIntentOptions {
  apiKey?: string;
  baseURL?: string;
  model?: string;
}

const SYSTEM_PROMPT = [
  "You classify user messages for a Bitrefill shopping agent.",
  "Return JSON with an `action` field:",
  "",
  '- "browse" — user is asking what is available, comparing options, or exploring the catalog WITHOUT asking to buy yet.',
  '  Examples: "what options do I have?", "what can I get for 2 euros?", "show me gift cards under $10"',
  '  Keys: {"action":"browse","searchQuery":string,"maxBudget":number|null,"currency":string,"country":string}',
  "",
  '- "purchase" — user clearly wants to buy/order/get a specific product now.',
  '  Examples: "buy me a $50 Uber card", "get a Japan eSIM under $30"',
  '  Keys: {"action":"purchase","product":string,"amount":number,"currency":string,"country":string,"chain":"base","paymentToken":"USDC"}',
  "",
  "Rules:",
  "- Questions ending with ? are usually browse unless they contain buy/order/get me/purchase.",
  "- maxBudget: extract numeric budget if mentioned (e.g. 2 euros → 2). Omit if not stated.",
  "- searchQuery: use the specific brand or product mentioned (e.g. amazon, uber, esim). Not generic \"gift card\" when user names a brand.",
  "- country: ISO-3166 alpha-2. MUST match any country/region the user names (e.g. Germany → DE, UK → GB). Default US only if no region is mentioned.",
  "- amount must be a number without currency symbols.",
].join("\n");

/** Fast path for obvious catalog questions — avoids misclassifying as purchase. */
export function looksLikeBrowseQuestion(prompt: string): boolean {
  const text = prompt.trim().toLowerCase();
  if (!text) return false;

  const hasBuyVerb = /\b(buy me|buy a|purchase|order|get me|grab me)\b/.test(text);
  if (hasBuyVerb) return false;

  return (
    /\?$/.test(text) ||
    /\b(what options|what can i|what could i|what do i have|what do you have|show me|list|recommend|suggest|help me choose|available|choices|find me|looking for)\b/.test(
      text,
    )
  );
}

function parseBudget(prompt: string): { amount?: number; currency: string } {
  const euro = prompt.match(/€\s*(\d+(?:\.\d+)?)/i) ?? prompt.match(/(\d+(?:\.\d+)?)\s*(?:eur|euros?)\b/i);
  if (euro) return { amount: Number(euro[1]), currency: "EUR" };

  const usd = prompt.match(/\$\s*(\d+(?:\.\d+)?)/) ?? prompt.match(/(\d+(?:\.\d+)?)\s*(?:usd|dollars?)\b/i);
  if (usd) return { amount: Number(usd[1]), currency: "USD" };

  return { currency: "USD" };
}

const COUNTRY_HINTS: Array<{ code: string; patterns: RegExp[] }> = [
  { code: "DE", patterns: [/\bgermany\b/i, /\bgerman\b/i, /\bdeutschland\b/i, /\bin de only\b/i] },
  { code: "US", patterns: [/\b(united states|usa|u\.s\.a?)\b/i, /\bamerica\b/i] },
  { code: "GB", patterns: [/\b(uk|u\.k\.|united kingdom|britain|british|england)\b/i] },
  { code: "FR", patterns: [/\bfrance\b/i, /\bfrench\b/i] },
  { code: "NL", patterns: [/\bnetherlands\b/i, /\bdutch\b/i, /\bholland\b/i] },
  { code: "JP", patterns: [/\bjapan\b/i, /\bjapanese\b/i, /\btokyo\b/i] },
  { code: "AU", patterns: [/\baustralia\b/i, /\baustralian\b/i] },
  { code: "MX", patterns: [/\bmexico\b/i, /\bmexican\b/i] },
  { code: "PL", patterns: [/\bpoland\b/i, /\bpolish\b/i] },
  { code: "SE", patterns: [/\bsweden\b/i, /\bswedish\b/i] },
  { code: "SG", patterns: [/\bsingapore\b/i] },
  { code: "ZA", patterns: [/\bsouth africa\b/i] },
];

/** Extract ISO country code from explicit region mentions in the prompt. */
export function extractCountry(prompt: string): string | null {
  const text = prompt.toLowerCase();
  for (const { code, patterns } of COUNTRY_HINTS) {
    if (patterns.some((pattern) => pattern.test(text))) return code;
  }
  return null;
}

/** Tune catalog search for regional storefronts (e.g. Amazon.de for Germany). */
export function refineSearchQuery(searchQuery: string, country: string): string {
  const q = searchQuery.toLowerCase().trim();
  if (country === "DE" && (q === "amazon" || q.includes("amazon"))) return "amazon.de";
  if (country === "GB" && (q === "amazon" || q.includes("amazon"))) return "amazon.co.uk";
  if (country === "AU" && (q === "amazon" || q.includes("amazon"))) return "amazon.com.au";
  if (country === "MX" && (q === "amazon" || q.includes("amazon"))) return "amazon.com.mx";
  if (country === "NL" && (q === "amazon" || q.includes("amazon"))) return "amazon.nl";
  if (country === "PL" && (q === "amazon" || q.includes("amazon"))) return "amazon.pl";
  if (country === "SE" && (q === "amazon" || q.includes("amazon"))) return "amazon.se";
  return searchQuery;
}

export function applyBrowsePromptHints(prompt: string, intent: BrowseIntent): BrowseIntent {
  const country = extractCountry(prompt) ?? intent.country;
  const searchQuery = refineSearchQuery(intent.searchQuery, country);
  const currency =
    country === "DE" || country === "FR" || country === "NL" || country === "PL"
      ? "EUR"
      : intent.currency;
  return { ...intent, country, searchQuery, currency };
}

export function extractSearchQuery(prompt: string): string {
  const lower = prompt.toLowerCase();
  const brands = [
    "amazon",
    "uber",
    "apple",
    "netflix",
    "spotify",
    "google play",
    "playstation",
    "xbox",
    "steam",
    "doordash",
  ];
  for (const brand of brands) {
    if (lower.includes(brand)) return brand;
  }
  if (lower.includes("esim") || lower.includes("e-sim")) return "esim";
  if (lower.includes("gift card") || lower.includes("giftcard")) return "gift card";
  return "gift card";
}

export function fallbackBrowseIntent(prompt: string): BrowseIntent {
  const { amount, currency } = parseBudget(prompt);
  const country = extractCountry(prompt) ?? (currency === "EUR" ? "DE" : "US");
  const searchQuery = refineSearchQuery(extractSearchQuery(prompt), country);
  return {
    action: "browse",
    searchQuery,
    maxBudget: amount,
    currency: country === "DE" ? "EUR" : currency,
    country,
  };
}

async function callLlm(prompt: string, options: ParseIntentOptions): Promise<unknown> {
  const apiKey = options.apiKey ?? process.env.DEEPSEEK_API_KEY ?? process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("An LLM API key (DEEPSEEK_API_KEY or OPENAI_API_KEY) is required to parse intents");
  }

  const baseURL =
    options.baseURL ?? process.env.DEEPSEEK_BASE_URL ?? (process.env.DEEPSEEK_API_KEY ? DEFAULT_BASE_URL : undefined);
  const model =
    options.model ??
    process.env.LLM_MODEL ??
    (process.env.OPENAI_API_KEY && !process.env.DEEPSEEK_API_KEY ? "gpt-4o-mini" : DEFAULT_MODEL);

  const client = new OpenAI({ apiKey, baseURL });
  const response = await client.chat.completions.create({
    model,
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: prompt },
    ],
  });

  const content = response.choices[0]?.message?.content;
  if (!content) throw new Error("The LLM did not return an intent payload");

  try {
    return JSON.parse(content);
  } catch {
    throw new Error("The LLM returned a non-JSON intent payload");
  }
}

export async function parseAgentIntent(userPrompt: string, options: ParseIntentOptions = {}): Promise<AgentIntent> {
  if (looksLikeBrowseQuestion(userPrompt)) {
    try {
      const parsed = await callLlm(userPrompt, options);
      const intent = AgentIntentSchema.parse(parsed);
      if (intent.action === "browse") return applyBrowsePromptHints(userPrompt, intent);
    } catch {
      // fall through to forced browse
    }
    return fallbackBrowseIntent(userPrompt);
  }

  const parsed = await callLlm(userPrompt, options);
  const intent = AgentIntentSchema.parse(parsed);
  if (intent.action === "browse") return applyBrowsePromptHints(userPrompt, intent);

  return intent;
}

/** @deprecated Use parseAgentIntent — kept for compatibility. */
export async function parseIntent(userPrompt: string, options: ParseIntentOptions = {}): Promise<PurchaseIntent> {
  const intent = await parseAgentIntent(userPrompt, options);
  if (intent.action === "browse") {
    throw new Error("This message is a catalog question, not a purchase request.");
  }
  return intent;
}
