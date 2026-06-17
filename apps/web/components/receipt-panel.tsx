// AgentPay UI — "Funktional" redesign (Dieter Rams / Swiss typographic)
"use client"

import { useState } from "react"
import { motion } from "framer-motion"
import { CircleCheck, Copy, Check, ExternalLink, QrCode, Receipt } from "lucide-react"
import type { PurchaseResponse } from "@/types"
import { cn } from "@/lib/utils"

interface ReceiptPanelProps {
  receipt: PurchaseResponse | null
}

function EmptyReceipt() {
  return (
    <div className="flex flex-col items-center justify-center border border-dashed border-foreground/20 bg-card px-6 py-12 text-center">
      <div className="flex size-11 items-center justify-center border border-foreground/20 bg-secondary">
        <Receipt className="size-5 text-muted-foreground" aria-hidden="true" />
      </div>
      <p className="mt-4 text-sm font-medium">No receipt yet</p>
      <p className="mt-1 max-w-[14rem] text-pretty text-xs leading-relaxed text-muted-foreground">
        Once a purchase completes, your redemption code and transaction details appear here.
      </p>
    </div>
  )
}

export function ReceiptPanel({ receipt }: ReceiptPanelProps) {
  const [copied, setCopied] = useState(false)

  if (!receipt) return <EmptyReceipt />

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(receipt.receipt.code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // clipboard unavailable — no-op
    }
  }

  const shortHash = `${receipt.payment.txHash.slice(0, 10)}…${receipt.payment.txHash.slice(-8)}`

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="border border-foreground/20 bg-card"
    >
      <div className="flex items-center justify-between border-b border-foreground/15 px-5 py-4">
        <div className="flex items-center gap-2">
          <CircleCheck className="size-4 text-[var(--accent-emerald)]" aria-hidden="true" />
          <p className="text-sm font-semibold tracking-tight">Purchase complete</p>
        </div>
        <span className="label-mono text-muted-foreground">Receipt</span>
      </div>

      <div className="divide-y divide-foreground/10">
        {/* Product */}
        <div className="px-5 py-4">
          <p className="label-mono text-muted-foreground">Product</p>
          <p className="mt-1.5 text-sm font-semibold leading-snug">{receipt.product.name}</p>
          {receipt.product.description && (
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {receipt.product.description}
            </p>
          )}
        </div>

        {/* Redemption code */}
        <div className="px-5 py-4">
          <p className="label-mono text-muted-foreground">Redemption code</p>
          <div className="mt-2 flex items-stretch gap-2">
            <div className="flex flex-1 items-center border border-foreground/20 bg-secondary px-3 py-2.5">
              <code className="truncate font-mono text-sm tracking-tight text-foreground">
                {receipt.receipt.code}
              </code>
            </div>
            <button
              type="button"
              onClick={copyCode}
              aria-label="Copy redemption code"
              className={cn(
                "flex w-11 shrink-0 items-center justify-center border transition-colors",
                copied
                  ? "border-[var(--accent-emerald)] text-[var(--accent-emerald)]"
                  : "border-foreground/20 bg-secondary text-muted-foreground hover:text-foreground",
              )}
            >
              {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            </button>
          </div>
          <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
            <QrCode className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {receipt.receipt.instructions}
          </p>
        </div>

        {/* Payment details */}
        <div className="px-5 py-4">
          <p className="label-mono text-muted-foreground">Payment</p>
          <div className="mt-2.5 flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Amount</span>
            <span className="font-mono text-sm font-semibold">
              {receipt.payment.amount} {receipt.payment.token}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Network</span>
            <span className="inline-flex items-center gap-1.5 font-mono text-xs">
              <span className="size-1.5 rounded-full bg-[var(--accent-blue)]" aria-hidden="true" />
              {receipt.payment.chain} · gasless x402
            </span>
          </div>
          <div className="mt-3 border-t border-foreground/10 pt-3">
            <span className="text-xs text-muted-foreground">Transaction</span>
            <a
              href={`https://basescan.org/tx/${receipt.payment.txHash}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 flex items-center justify-between gap-2 text-[var(--accent-blue)] transition-colors hover:underline"
            >
              <code className="truncate font-mono text-xs">{shortHash}</code>
              <span className="label-mono inline-flex shrink-0 items-center gap-1">
                Basescan
                <ExternalLink className="size-3" aria-hidden="true" />
              </span>
            </a>
          </div>
        </div>
      </div>
    </motion.div>
  )
}
