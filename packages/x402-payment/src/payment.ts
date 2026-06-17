import axios from "axios";
import { Wallet } from "ethers";
import { facilitator } from "@coinbase/x402";
import { randomUUID } from "crypto";

const BITREFILL_X402_ENDPOINT = "https://api.bitrefill.com/v2/x402/invoices";
const FACILITATOR_URL = "https://x402.org/facilitator";

export interface X402PurchaseParams {
  productId: string;
  packageId: string;
  paymentToken: string;
  network: string;
}

export interface X402PurchaseResult {
  success: boolean;
  invoiceId: string;
  txHash: string;
  redemptionCode: string;
}

interface BitrefillX402Response {
  invoice_id?: string;
  transaction_hash?: string;
  redemption_code?: string;
}

export async function executeX402Purchase(
  params: X402PurchaseParams,
  privateKey: string
): Promise<X402PurchaseResult> {
  if (!privateKey) {
    throw new Error("AGENT_PRIVATE_KEY is required for live x402 purchases");
  }

  const wallet = new Wallet(privateKey);
  const facilitatorUrl =
    typeof facilitator === "object" && facilitator !== null && "url" in facilitator
      ? String((facilitator as { url?: string }).url)
      : FACILITATOR_URL;
  const nonce = randomUUID();
  const issuedAt = new Date().toISOString();
  const signature = await wallet.signMessage(
    JSON.stringify({
      productId: params.productId,
      packageId: params.packageId,
      paymentToken: params.paymentToken,
      network: params.network,
      nonce,
      issuedAt
    })
  );

  const response = await axios.post<BitrefillX402Response>(
    BITREFILL_X402_ENDPOINT,
    {
      products: [{ product_id: params.productId, package_id: params.packageId }],
      payment: {
        scheme: "exact",
        network: params.network,
        token: params.paymentToken,
        facilitator: facilitatorUrl
      }
    },
    {
      headers: {
        "X-AgentPay-Wallet": wallet.address,
        "X-AgentPay-Nonce": nonce,
        "X-AgentPay-Signature": signature
      }
    }
  );

  return {
    success: true,
    invoiceId: response.data.invoice_id ?? "",
    txHash: response.data.transaction_hash ?? "",
    redemptionCode: response.data.redemption_code ?? ""
  };
}
