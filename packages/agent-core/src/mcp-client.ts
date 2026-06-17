import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { getMcpText, parseBuyResponse, parseInvoiceText, parseProductDetailsText } from "./mcp-response.js";

function getToolText(result: unknown): string {
  return getMcpText(result);
}

const BITREFILL_MCP_URL = "https://api.bitrefill.com/mcp";

const SEARCH_TOOL = "search-products";
// Hosted MCP uses get-product-details; self-hosted sample uses product-details.
const DETAILS_TOOLS = ["get-product-details", "product-details"] as const;

export interface BitrefillProduct {
  id: string;
  name: string;
  category: string;
  price: number;
  currency: string;
  description?: string;
}

export interface BitrefillMCPClientOptions {
  mcpUrl?: string;
  apiKey?: string;
}

type UnknownRecord = Record<string, unknown>;

/** Hosted Bitrefill MCP uses the API key in the URL path, not Bearer auth. */
function resolveMcpUrl(mcpUrl?: string, apiKey?: string): { url: URL; useBearerAuth: boolean } {
  const base = (mcpUrl ?? BITREFILL_MCP_URL).replace(/\/$/, "");

  if (apiKey) {
    if (base.endsWith(`/${apiKey}`)) {
      return { url: new URL(base), useBearerAuth: false };
    }
    if (base.endsWith("/mcp")) {
      return { url: new URL(`${base}/${apiKey}`), useBearerAuth: false };
    }
    // Self-hosted sample servers expect Bearer auth against a custom base URL.
    return { url: new URL(base), useBearerAuth: true };
  }

  return { url: new URL(base), useBearerAuth: false };
}

export class BitrefillMCPClient {
  private readonly client: Client;
  private readonly url: URL;
  private readonly apiKey?: string;
  private readonly useBearerAuth: boolean;
  private connected = false;

  constructor(options?: string | BitrefillMCPClientOptions) {
    const resolved = typeof options === "string" ? { mcpUrl: options } : options ?? {};
    this.apiKey = resolved.apiKey ?? process.env.BITREFILL_API_KEY;
    const { url, useBearerAuth } = resolveMcpUrl(resolved.mcpUrl, this.apiKey);
    this.url = url;
    this.useBearerAuth = useBearerAuth;
    this.client = new Client({ name: "AgentPay", version: "1.0.0" });
  }

  private authHeaders(): Record<string, string> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (this.useBearerAuth && this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }
    return headers;
  }

  async connect(): Promise<void> {
    if (this.connected) return;
    const headers = this.authHeaders();

    try {
      const transport = new StreamableHTTPClientTransport(this.url, {
        requestInit: { headers }
      });
      await this.client.connect(transport);
    } catch (streamableError) {
      if (!this.useBearerAuth) {
        throw streamableError;
      }

      const sseOptions = {
        requestInit: { headers },
        eventSourceInit: {
          fetch: (input: string | URL | Request, init?: RequestInit) =>
            fetch(input, {
              ...init,
              headers: { ...(init?.headers as Record<string, string> | undefined), ...headers }
            })
        }
      } as unknown as ConstructorParameters<typeof SSEClientTransport>[1];

      const transport = new SSEClientTransport(this.url, sseOptions);
      await this.client.connect(transport);
    }

    this.connected = true;
  }

  async close(): Promise<void> {
    if (!this.connected) return;
    await this.client.close();
    this.connected = false;
  }

  async searchProducts(query: string, country = "US"): Promise<BitrefillProduct[]> {
    await this.connect();
    const result = await this.client.callTool({
      name: SEARCH_TOOL,
      // Hosted MCP search uses `query`; `q` alone browses the catalog.
      arguments: { query, country },
    });
    return extractRecords(result).map(normalizeProduct);
  }

  async getProductDetails(productId: string, currency = "USD"): Promise<BitrefillProduct> {
    const parsed = await this.getProductDetailsParsed(productId, currency);
    return {
      id: parsed.id,
      name: parsed.name,
      category: parsed.categories[0] ?? "uncategorized",
      price: Number(parsed.packages[0]?.packageValue ?? parsed.range?.min ?? 0),
      currency: parsed.currency,
    };
  }

  async getProductDetailsText(productId: string, currency = "USD"): Promise<string> {
    await this.connect();
    let lastError: unknown;
    for (const toolName of DETAILS_TOOLS) {
      try {
        const result = await this.client.callTool({
          name: toolName,
          arguments: { product_id: productId, id: productId, currency },
        });
        const text = getToolText(result);
        if (text && !text.startsWith("error:") && !text.includes("MCP error")) return text;
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new Error(`No details returned for product ${productId}`);
  }

  async getProductDetailsParsed(productId: string, currency = "USD") {
    const parsed = parseProductDetailsText(await this.getProductDetailsText(productId, currency));
    if (!parsed) throw new Error(`Unable to parse product details for ${productId}`);
    return parsed;
  }

  async callMcpTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    await this.connect();
    return this.client.callTool({ name, arguments: args });
  }

  async buyWithBalance(productId: string, packageValue: string, balanceCurrency: string) {
    const result = await this.callMcpTool("buy-products", {
      cart_items: [{ product_id: productId, package_id: packageValue }],
      payment_method: "balance",
      balance_currency: balanceCurrency,
      return_payment_link: false,
    });
    return parseBuyResponse(getMcpText(result));
  }

  async getInvoice(invoiceId: string, invoiceAccessToken: string) {
    const result = await this.callMcpTool("get-invoice-by-id", {
      invoice_id: invoiceId,
      invoice_access_token: invoiceAccessToken,
    });
    return parseInvoiceText(getMcpText(result));
  }
}

function asArray(value: unknown): UnknownRecord[] | null {
  if (Array.isArray(value)) {
    return value.filter((item): item is UnknownRecord => typeof item === "object" && item !== null);
  }
  return null;
}

function recordsFromContainer(value: unknown): UnknownRecord[] | null {
  const direct = asArray(value);
  if (direct) return direct;

  if (value && typeof value === "object") {
    const container = value as UnknownRecord;
    return (
      asArray(container.products) ??
      asArray(container.data) ??
      asArray(container.results) ??
      asArray(container.items)
    );
  }
  return null;
}

function parseBitrefillMcpText(text: string): UnknownRecord[] {
  if (text.includes("MCP error") || text.includes("Input validation error")) return [];

  const products: UnknownRecord[] = [];
  const blocks = text.split(/\n(?=- _id:)/);

  for (const block of blocks) {
    if (!block.includes("_id:")) continue;
    const record: UnknownRecord = {};

    const idMatch = block.match(/_id:\s*(\S+)/);
    if (idMatch) record._id = idMatch[1];

    const nameMatch = block.match(/^\s*name:\s*(.+)$/m);
    if (nameMatch) record.name = nameMatch[1].trim();

    const slugMatch = block.match(/^\s*slug:\s*(\S+)/m);
    if (slugMatch) record.slug = slugMatch[1];

    const currencyMatch = block.match(/^\s*currency:\s*(\S+)/m);
    if (currencyMatch) record.currency = currencyMatch[1];

    const categoryMatch = block.match(/categories\[\d+\]:\s*(.+)/);
    if (categoryMatch) {
      record.categories = categoryMatch[1].split(",").map((c) => c.trim());
    }

    const typeMatch = block.match(/^\s*type:\s*(\S+)/m);
    if (typeMatch) record.type = typeMatch[1];

    if (record._id || record.name) products.push(record);
  }

  if (products.length > 0) return products;

  // Single product detail response (id: slug, not a list).
  const detail = parseBitrefillProductDetail(text);
  return detail ? [detail] : [];
}

function parseBitrefillProductDetail(text: string): UnknownRecord | null {
  const idMatch = text.match(/^id:\s*(\S+)/m);
  const nameMatch = text.match(/^name:\s*(.+)$/m);
  if (!idMatch && !nameMatch) return null;

  const record: UnknownRecord = {};
  if (idMatch) {
    record.id = idMatch[1];
    record._id = idMatch[1];
    record.slug = idMatch[1];
  }
  if (nameMatch) record.name = nameMatch[1].trim();

  const currencyMatch = text.match(/^currency:\s*(\S+)/m);
  if (currencyMatch) record.currency = currencyMatch[1];

  const categoriesMatch = text.match(/^categories\[\d+\]:\s*(.+)$/m);
  if (categoriesMatch) {
    record.categories = categoriesMatch[1].split(",").map((c) => c.trim());
  }

  const packageLine = text.match(/packages\[\d+\].*?:\n\s+(\S+),\"(\d+)\"/);
  if (packageLine) {
    record.packages = [{ package_id: packageLine[1], package_value: packageLine[2] }];
  }

  const rangeMin = text.match(/range:\n\s+min:\s*(\d+(?:\.\d+)?)/);
  if (rangeMin) record.range = { min: Number(rangeMin[1]) };

  return record.id || record.name ? record : null;
}

function extractRecords(result: unknown): UnknownRecord[] {
  if (!result || typeof result !== "object") return [];
  const payload = result as UnknownRecord;

  const structured = recordsFromContainer(payload.structuredContent);
  if (structured && structured.length > 0) return structured;

  const content = payload.content;
  if (Array.isArray(content)) {
    for (const block of content) {
      if (block && typeof block === "object" && (block as UnknownRecord).type === "text") {
        const text = (block as UnknownRecord).text;
        if (typeof text === "string") {
          if (text.includes("MCP error") || text.includes("Input validation error")) continue;
          try {
            const parsed = recordsFromContainer(JSON.parse(text));
            if (parsed && parsed.length > 0) return parsed;
          } catch {
            const fromText = parseBitrefillMcpText(text);
            if (fromText.length > 0) return fromText;
          }
        }
      }
    }

    const inlineRecords = content.filter(
      (block): block is UnknownRecord =>
        typeof block === "object" &&
        block !== null &&
        ("id" in block || "name" in block || "title" in block)
    );
    if (inlineRecords.length > 0) return inlineRecords;
  }

  return [];
}

function pickString(record: UnknownRecord, keys: string[], fallback: string): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return fallback;
}

function pickPrice(record: UnknownRecord): number {
  const candidates: unknown[] = [record.price, record.amount, record.value];

  const range = record.range;
  if (range && typeof range === "object") {
    const min = (range as UnknownRecord).min;
    if (typeof min === "number") candidates.push(min);
  }

  const packages = record.packages;
  if (Array.isArray(packages) && packages.length > 0 && typeof packages[0] === "object") {
    const first = packages[0] as UnknownRecord;
    candidates.push(first.package_value, first.value, first.price, first.amount);
  }

  for (const candidate of candidates) {
    const numeric = typeof candidate === "string" ? Number(candidate) : candidate;
    if (typeof numeric === "number" && Number.isFinite(numeric)) return numeric;
  }
  return 0;
}

function normalizeProduct(record: UnknownRecord): BitrefillProduct {
  const categories = record.categories;
  const categoryFromList = Array.isArray(categories) && typeof categories[0] === "string" ? (categories[0] as string) : undefined;

  return {
    id: pickString(record, ["id", "slug", "_id", "product_id"], "unknown"),
    name: pickString(record, ["name", "title"], "Unknown product"),
    category: categoryFromList ?? pickString(record, ["category", "type"], "uncategorized"),
    price: pickPrice(record),
    currency: pickString(record, ["currency", "currency_code"], "USD"),
    description:
      typeof record.description === "string"
        ? record.description
        : typeof record.summary === "string"
          ? record.summary
          : undefined
  };
}
