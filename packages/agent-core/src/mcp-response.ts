type UnknownRecord = Record<string, unknown>;

export function getMcpTextBlocks(result: unknown): string[] {
  if (!result || typeof result !== "object") return [];
  const content = (result as UnknownRecord).content;
  if (!Array.isArray(content)) return [];
  return content
    .filter((block): block is UnknownRecord => typeof block === "object" && block !== null)
    .filter((block) => block.type === "text" && typeof block.text === "string")
    .map((block) => block.text as string);
}

export function getMcpText(result: unknown): string {
  return getMcpTextBlocks(result).join("\n");
}

export function parseEmbeddedJson<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]) as T;
    } catch {
      return null;
    }
  }
}

export interface ParsedPackage {
  packageId: string;
  packageValue: string;
  packageCurrency: string;
  paymentPrice?: string;
  paymentCurrency?: string;
}

export interface ParsedBalance {
  balanceCurrency: string;
  balance: number;
  equivalentInProductCurrency: number;
  primary: boolean;
}

export interface ParsedProductDetails {
  id: string;
  name: string;
  currency: string;
  categories: string[];
  packages: ParsedPackage[];
  range?: { min: number; max: number; step: number; currency: string };
  balances: ParsedBalance[];
}

export function parseProductDetailsText(text: string): ParsedProductDetails | null {
  if (text.includes("MCP error") || text.startsWith("error:")) return null;

  const id = text.match(/^id:\s*(\S+)/m)?.[1];
  const name = text.match(/^name:\s*(.+)$/m)?.[1]?.trim();
  if (!id || !name) return null;

  const currency = text.match(/^currency:\s*(\S+)/m)?.[1] ?? "USD";
  const categoriesLine = text.match(/^categories\[\d+\]:\s*(.+)$/m)?.[1];
  const categories = categoriesLine ? categoriesLine.split(",").map((c) => c.trim()) : [];

  const packages: ParsedPackage[] = [];
  const packageLines = text.match(/^\s+\S+<&>\S+,\"[^\"]+\",\w+,\"[^\"]+\",\w+/gm) ?? [];
  for (const line of packageLines) {
    const match = line.trim().match(/^(\S+<&>\S+),\"([^\"]+)\",(\w+),\"([^\"]+)\",(\w+)/);
    if (!match) continue;
    packages.push({
      packageId: match[1],
      packageValue: match[2],
      packageCurrency: match[3],
      paymentPrice: match[4],
      paymentCurrency: match[5],
    });
  }

  const rangeMin = text.match(/range:\n\s+min:\s*(\d+(?:\.\d+)?)/);
  const rangeMax = text.match(/range:\n[\s\S]*?\n\s+max:\s*(\d+(?:\.\d+)?)/);
  const rangeStep = text.match(/range:\n[\s\S]*?\n\s+step:\s*(\d+(?:\.\d+)?)/);
  const rangeCurrency = text.match(/range:\n[\s\S]*?\n\s+currency:\s*(\w+)/);

  const balances: ParsedBalance[] = [];
  const balanceBlocks = text.matchAll(
    /- payment_method: balance\n\s+balance_currency: (\w+)\n\s+balance: (\d+(?:\.\d+)?)\n\s+equivalent_in_product_currency: (\d+(?:\.\d+)?)\n\s+primary: (true|false)/g,
  );
  for (const match of balanceBlocks) {
    balances.push({
      balanceCurrency: match[1],
      balance: Number(match[2]),
      equivalentInProductCurrency: Number(match[3]),
      primary: match[4] === "true",
    });
  }

  return {
    id,
    name,
    currency,
    categories,
    packages,
    range:
      rangeMin && rangeMax
        ? {
            min: Number(rangeMin[1]),
            max: Number(rangeMax[1]),
            step: Number(rangeStep?.[1] ?? 1),
            currency: rangeCurrency?.[1] ?? currency,
          }
        : undefined,
    balances,
  };
}

export function pickPackageValue(details: ParsedProductDetails, amount: number): string {
  if (details.packages.length > 0) {
    const numericPackages = details.packages
      .map((pkg) => ({ pkg, value: Number(pkg.packageValue) }))
      .filter((entry) => Number.isFinite(entry.value))
      .sort((a, b) => a.value - b.value);

    const exact = numericPackages.find((entry) => entry.value === amount);
    if (exact) return exact.pkg.packageValue;

    const closest = numericPackages.reduce<{ pkg: ParsedPackage; diff: number } | null>((best, entry) => {
      const diff = Math.abs(entry.value - amount);
      if (!best || diff < best.diff) return { pkg: entry.pkg, diff };
      return best;
    }, null);
    if (closest) return closest.pkg.packageValue;
  }

  if (details.range) {
    const { min, max, step } = details.range;
    const clamped = Math.min(Math.max(amount, min), max);
    const stepped = Math.round(clamped / step) * step;
    return stepped.toString();
  }

  return amount.toString();
}

export function pickBalanceCurrency(details: ParsedProductDetails, preferred?: string): string {
  if (preferred) return preferred;

  const funded = details.balances
    .filter((balance) => balance.balance > 0)
    .sort((a, b) => b.equivalentInProductCurrency - a.equivalentInProductCurrency);

  if (funded[0]) return funded[0].balanceCurrency;

  const primary = details.balances.find((balance) => balance.primary);
  return primary?.balanceCurrency ?? "USD";
}

export interface ParsedBuyResponse {
  invoiceId: string;
  invoiceAccessToken: string;
}

export function parseBuyResponse(text: string): ParsedBuyResponse {
  if (text.startsWith("error:") || text.includes("MCP error")) {
    throw new Error(text.replace(/^error:\s*/i, "").trim());
  }

  const embedded = parseEmbeddedJson<{
    response?: { invoice_id?: string; invoice_access_token?: string };
  }>(text);

  const invoiceId = embedded?.response?.invoice_id ?? text.match(/invoice_id":\s*"([^"]+)"/)?.[1];
  const invoiceAccessToken =
    embedded?.response?.invoice_access_token ?? text.match(/invoice_access_token":\s*"([^"]+)"/)?.[1];

  if (!invoiceId || !invoiceAccessToken) {
    throw new Error("Bitrefill buy-products did not return an invoice");
  }

  return { invoiceId, invoiceAccessToken };
}

export interface ParsedInvoiceDelivery {
  status: string;
  redemptionCode?: string;
  instructions?: string;
  accessLink?: string;
  paymentCurrency?: string;
  paymentPrice?: string;
}

export function parseInvoiceText(text: string): ParsedInvoiceDelivery {
  if (text.startsWith("error:") || text.includes("MCP error")) {
    throw new Error(text.replace(/^error:\s*/i, "").trim());
  }

  const status =
    text.match(/^invoice_status:\s*(\S+)/m)?.[1] ??
    text.match(/^status:\s*(\S+)/m)?.[1] ??
    "unknown";

  const redemptionCode =
    text.match(/pin:\s*"([^"]+)"/)?.[1] ??
    text.match(/code:\s*"([^"]+)"/)?.[1] ??
    text.match(/pin:\s*(\S+)/)?.[1];

  const instructions = text.match(/instructions:\s*(.+)$/m)?.[1]?.trim();
  const accessLink = text.match(/access_link:\s*"([^"]+)"/)?.[1];
  const paymentCurrency = text.match(/detected_payment_info:[\s\S]*?currency:\s*(\w+)/)?.[1];
  const paymentPrice = text.match(/detected_payment_info:[\s\S]*?price:\s*"([^"]+)"/)?.[1];

  return { status, redemptionCode, instructions, accessLink, paymentCurrency, paymentPrice };
}
