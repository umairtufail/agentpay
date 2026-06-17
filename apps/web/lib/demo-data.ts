// AgentPay UI v2 — visual redesign, integration-compatible

import type { DemoScenario, Product, PurchaseResponse } from "@/types"

export const defaultPrompt =
  "Get me a 10GB eSIM for Japan, under $30, pay with USDC on Base"

export const fallbackProduct: Product = {
  id: "bitrefill-generic",
  name: "Bitrefill product",
  description: "A product matched from the Bitrefill catalog.",
  price: "24.00",
  category: "Gift Card",
  provider: "Bitrefill",
}

export const demoScenarios: DemoScenario[] = [
  {
    id: "tokyo-esim",
    title: "Tokyo eSIM",
    description: "10GB data eSIM for a trip to Japan, paid in USDC.",
    prompt: "Get me a 10GB eSIM for Japan, under $30, pay with USDC on Base",
    category: "Travel / Connectivity",
    accent: "emerald",
  },
  {
    id: "uber-credits",
    title: "Uber Credits",
    description: "$50 Uber gift card to cover rides this week.",
    prompt: "Buy me a $50 Uber gift card and pay with USDC on Base",
    category: "Gift Cards",
    accent: "blue",
  },
  {
    id: "guardrail-block",
    title: "Guardrail Block",
    description: "Oversized request that the on-chain limit rejects.",
    prompt: "Buy me $500 of gift cards right now",
    category: "Spend Protection",
    accent: "red",
  },
]

export const receiptByScenario: Record<string, PurchaseResponse> = {
  "tokyo-esim": {
    success: true,
    product: {
      name: "Japan Travel eSIM — 10GB / 30 days",
      description: "Instant-activation data plan covering all of Japan.",
      price: "$24.00",
      category: "eSIM",
      provider: "Bitrefill",
    },
    payment: {
      amount: "24.00",
      token: "USDC",
      chain: "Base",
      txHash: "0x9f2c4a7b8e1d3f6a0c5b9d2e4f7a1c8b3d6e9f2a5c8b1d4e7f0a3c6b9d2e5f8a",
    },
    receipt: {
      code: "ESIM-JP-10GB-7Q4M-2XKD",
      instructions: "Scan the QR code or enter the activation code in Settings → Cellular → Add eSIM.",
      qrLabel: "Japan eSIM activation",
    },
    guardrail: { dailyLimit: 100, spentToday: 24, remaining: 76 },
  },
  "uber-credits": {
    success: true,
    product: {
      name: "Uber Gift Card — $50",
      description: "Credit applied to rides and Uber Eats in supported regions.",
      price: "$50.00",
      category: "Gift Card",
      provider: "Bitrefill",
    },
    payment: {
      amount: "50.00",
      token: "USDC",
      chain: "Base",
      txHash: "0x3a8d1f6b9c2e5a7d0f4b8c1e6a9d2f5b8c3e6a9d1f4b7c0e3a6d9f2b5c8e1a4d",
    },
    receipt: {
      code: "UBER-50-9KX2-LMN4-77QP",
      instructions: "Open the Uber app → Wallet → Add gift card and enter this code.",
      qrLabel: "Uber gift card",
    },
    guardrail: { dailyLimit: 100, spentToday: 50, remaining: 50 },
  },
}
