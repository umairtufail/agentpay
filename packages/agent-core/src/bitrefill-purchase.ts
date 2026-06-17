import type { BitrefillMCPClient } from "./mcp-client.js";
import { pickBalanceCurrency, pickPackageValue } from "./mcp-response.js";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface PurchaseWithBalanceOptions {
  productId: string;
  amount: number;
  pricingCurrency?: string;
  balanceCurrency?: string;
  pollAttempts?: number;
  pollIntervalMs?: number;
}

export interface PurchaseWithBalanceResult {
  invoiceId: string;
  redemptionCode: string;
  instructions: string;
  accessLink?: string;
  paymentMethod: "balance";
  paymentCurrency: string;
  paymentPrice: string;
  packageValue: string;
  productName: string;
  productCategory: string;
}

export async function purchaseWithBalance(
  client: BitrefillMCPClient,
  options: PurchaseWithBalanceOptions,
): Promise<PurchaseWithBalanceResult> {
  const {
    productId,
    amount,
    pricingCurrency = "USD",
    balanceCurrency,
    pollAttempts = 10,
    pollIntervalMs = 2000,
  } = options;

  const productDetails = await client.getProductDetailsParsed(productId, pricingCurrency);
  const packageValue = pickPackageValue(productDetails, amount);
  const fundedCurrency = pickBalanceCurrency(productDetails, balanceCurrency);

  const { invoiceId, invoiceAccessToken } = await client.buyWithBalance(
    productId,
    packageValue,
    fundedCurrency,
  );

  let invoice = await client.getInvoice(invoiceId, invoiceAccessToken);
  for (let attempt = 0; attempt < pollAttempts; attempt += 1) {
    if (invoice.redemptionCode) break;
    if (invoice.status === "complete" || invoice.status === "delivered") break;
    await wait(pollIntervalMs);
    invoice = await client.getInvoice(invoiceId, invoiceAccessToken);
  }

  if (!invoice.redemptionCode) {
    throw new Error(`Invoice ${invoiceId} did not deliver a redemption code in time`);
  }

  return {
    invoiceId,
    redemptionCode: invoice.redemptionCode,
    instructions: invoice.instructions ?? "Redeem this code from your Bitrefill account.",
    accessLink: invoice.accessLink,
    paymentMethod: "balance",
    paymentCurrency: invoice.paymentCurrency ?? fundedCurrency,
    paymentPrice: invoice.paymentPrice ?? packageValue,
    packageValue,
    productName: productDetails.name,
    productCategory: productDetails.categories[0] ?? "giftcards",
  };
}
