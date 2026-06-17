import type { BitrefillProduct } from "./mcp-client.js";

interface RestPackage {
  value?: string;
  amount?: number;
  price?: number;
}

interface RestProduct {
  id?: string;
  slug?: string;
  name?: string;
  currency?: string;
  categories?: string[];
  packages?: RestPackage[];
}

function normalizeRestProduct(record: RestProduct): BitrefillProduct {
  const firstPackage = record.packages?.[0];
  const price =
    typeof firstPackage?.amount === "number"
      ? firstPackage.amount
      : typeof firstPackage?.value === "string"
        ? Number(firstPackage.value)
        : 0;

  return {
    id: record.id ?? record.slug ?? "unknown",
    name: record.name ?? "Unknown product",
    category: record.categories?.[0] ?? "uncategorized",
    price: Number.isFinite(price) ? price : 0,
    currency: record.currency ?? "USD",
  };
}

/** Reliable catalog search via Bitrefill REST API (works in Next.js server). */
export async function searchBitrefillCatalog(
  query: string,
  country = "US",
  apiKey?: string,
): Promise<BitrefillProduct[]> {
  const key = apiKey ?? process.env.BITREFILL_API_KEY;
  if (!key) {
    throw new Error("BITREFILL_API_KEY is required to search Bitrefill");
  }

  const url = new URL("https://api.bitrefill.com/v2/products/search");
  url.searchParams.set("q", query);
  url.searchParams.set("country", country);
  url.searchParams.set("limit", "25");

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${key}`,
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(25_000),
      });

      if (!response.ok) {
        throw new Error(`Bitrefill catalog search failed: HTTP ${response.status}`);
      }

      const json = (await response.json()) as { data?: RestProduct[] };
      return (json.data ?? []).map(normalizeRestProduct);
    } catch (err) {
      lastError = err;
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
      }
    }
  }

  const reason = lastError instanceof Error ? lastError.message : "network error";
  throw new Error(`Bitrefill catalog search failed (${reason}). Check your connection and API key.`);
}

/** Prefer products that match the requested country when the API returns mixed regions. */
export function filterProductsForCountry(
  products: BitrefillProduct[],
  country: string,
  strict = false,
): BitrefillProduct[] {
  if (!products.length) return products;

  const countryMatchers: Record<string, RegExp[]> = {
    DE: [/germany/i, /amazon\.de/i, /\bde\b/i],
    GB: [/united kingdom/i, /amazon\.co\.uk/i, /\buk\b/i],
    US: [/united states/i, /amazon\.com(?!\.)/i, /\busa\b/i],
    NL: [/netherlands/i, /amazon\.nl/i],
    AU: [/australia/i, /amazon\.com\.au/i],
    MX: [/mexico/i, /amazon\.com\.mx/i],
    PL: [/poland/i, /amazon\.pl/i],
    SE: [/sweden/i, /amazon\.se/i],
    JP: [/japan/i, /\bjp\b/i],
  };

  const patterns = countryMatchers[country];
  if (!patterns) return products;

  const matched = products.filter((p) => patterns.some((re) => re.test(p.name)));
  if (matched.length) return matched;
  return strict ? [] : products;
}
