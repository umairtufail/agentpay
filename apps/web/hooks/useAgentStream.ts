"use client"

// AgentPay — SSE client hook with local fallback simulation.
// Contract preserved: onEvent, onComplete, onBlocked, onError?, onMode?

import { useCallback, useRef, useState } from "react"
import type { AgentEvent, AgentMode, PurchaseResponse } from "@/types"
import { receiptByScenario } from "@/lib/demo-data"

interface UseAgentStreamCallbacks {
  onEvent: (event: AgentEvent) => void
  onComplete: (purchase: PurchaseResponse) => void
  onBrowseComplete?: () => void
  onBlocked: (reason: string) => void
  onError?: (message: string) => void
  onMode?: (mode: AgentMode) => void
}

function rid() {
  return Math.random().toString(36).slice(2, 10)
}

function nowIso() {
  return new Date().toISOString()
}

// Local fallback used only when the network request fails entirely.
async function runLocalSimulation(
  prompt: string,
  cbs: UseAgentStreamCallbacks,
  shouldStop: () => boolean,
) {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
  const p = prompt.toLowerCase()
  const blockMatch = p.match(/\$?\s?(\d{3,})/)
  const isBlock = blockMatch && Number(blockMatch[1]) > 100
  const kind = p.includes("uber") || p.includes("gift") ? "uber-credits" : "tokyo-esim"

  cbs.onMode?.("demo")

  cbs.onEvent({
    id: rid(),
    type: "thinking",
    title: "Understanding the request",
    message: `Parsing intent: "${prompt}".`,
    timestamp: nowIso(),
    data: { mode: "demo" },
  })
  await wait(800)
  if (shouldStop()) return

  cbs.onEvent({
    id: rid(),
    type: "searching",
    title: "Searching Bitrefill",
    message: "Querying the Bitrefill catalog over MCP.",
    timestamp: nowIso(),
    data: { mode: "demo" },
  })
  await wait(900)
  if (shouldStop()) return

  if (isBlock) {
    const reason = `Amount $${Number(blockMatch![1]).toFixed(2)} exceeds daily limit of $100.00`
    cbs.onEvent({
      id: rid(),
      type: "guardrail",
      title: "Purchase blocked by guardrail",
      message: "The smart-contract spend limit rejected this transaction. Funds are safe.",
      timestamp: nowIso(),
      data: { mode: "demo", guardrailStatus: "blocked", reason },
    })
    await wait(500)
    if (shouldStop()) return
    cbs.onEvent({
      id: rid(),
      type: "error",
      title: "No payment executed",
      message: "Agent stopped safely.",
      timestamp: nowIso(),
      data: { mode: "demo" },
    })
    cbs.onBlocked(reason)
    return
  }

  const purchase = receiptByScenario[kind]

  cbs.onEvent({
    id: rid(),
    type: "guardrail",
    title: "Spend guardrail approved",
    message: `On-chain policy check passed for $${purchase.payment.amount}.`,
    timestamp: nowIso(),
    data: { mode: "demo", guardrailStatus: "approved", amount: purchase.payment.amount },
  })
  await wait(900)
  if (shouldStop()) return

  cbs.onEvent({
    id: rid(),
    type: "payment",
    title: "Executing x402 payment",
    message: `Signing a gasless ${purchase.payment.token} payment on ${purchase.payment.chain}.`,
    timestamp: nowIso(),
    data: { mode: "demo", amount: purchase.payment.amount, txHash: purchase.payment.txHash },
  })
  await wait(1000)
  if (shouldStop()) return

  cbs.onEvent({
    id: rid(),
    type: "complete",
    title: "Purchase complete",
    message: `${purchase.product.name} secured.`,
    timestamp: nowIso(),
    data: { mode: "demo", purchase, receipt: purchase.receipt.code },
  })
  cbs.onComplete(purchase)
}

export function useAgentStream(callbacks: UseAgentStreamCallbacks) {
  const [isStreaming, setIsStreaming] = useState(false)
  const stoppedRef = useRef(false)
  const cbsRef = useRef(callbacks)
  cbsRef.current = callbacks

  const start = useCallback(async (prompt: string) => {
    stoppedRef.current = false
    setIsStreaming(true)
    const cbs = cbsRef.current
    const shouldStop = () => stoppedRef.current

    try {
      const res = await fetch("/api/agent/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      })

      if (!res.ok || !res.body) {
        throw new Error(`Stream request failed: ${res.status}`)
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ""

      while (true) {
        if (stoppedRef.current) {
          await reader.cancel()
          break
        }
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })

        const chunks = buffer.split("\n\n")
        buffer = chunks.pop() ?? ""

        for (const chunk of chunks) {
          const line = chunk.trim()
          if (!line.startsWith("data:")) continue
          const json = line.slice(5).trim()
          if (!json) continue
          try {
            const event = JSON.parse(json) as AgentEvent
            cbs.onEvent(event)
            if (event.data?.mode) cbs.onMode?.(event.data.mode)
            if (event.type === "complete" && event.data?.purchase) {
              cbs.onComplete(event.data.purchase)
            } else if (event.type === "complete" && event.data?.browseOnly) {
              cbs.onBrowseComplete?.()
            }
            if (event.type === "guardrail" && event.data?.guardrailStatus === "blocked") {
              cbs.onBlocked(event.data.reason ?? "Purchase blocked by guardrail")
            }
          } catch {
            // ignore malformed chunk
          }
        }
      }
    } catch (err) {
      // Network failure → local fallback simulation.
      try {
        await runLocalSimulation(prompt, cbs, shouldStop)
      } catch {
        cbs.onError?.(err instanceof Error ? err.message : "Agent stream failed")
      }
    } finally {
      setIsStreaming(false)
    }
  }, [])

  const stop = useCallback(() => {
    stoppedRef.current = true
    setIsStreaming(false)
  }, [])

  return { start, stop, isStreaming }
}
