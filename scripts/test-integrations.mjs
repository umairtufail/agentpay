/**
 * Quick connectivity check for AgentPay API keys and MCP.
 * Usage: node scripts/test-integrations.mjs
 */
import { readFileSync, existsSync } from "node:fs"
import { resolve, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, "..")

function loadEnvFile(path) {
  if (!existsSync(path)) return
  const text = readFileSync(path, "utf8")
  for (const line of text.split("\n")) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const eq = trimmed.indexOf("=")
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    const value = trimmed.slice(eq + 1).trim()
    if (!process.env[key]) process.env[key] = value
  }
}

// Root .env first, then web overrides
loadEnvFile(resolve(root, ".env"))
loadEnvFile(resolve(root, "apps/web/.env.local"))

function mask(value) {
  if (!value) return "(not set)"
  if (value.length <= 8) return "****"
  return `${value.slice(0, 4)}…${value.slice(-4)}`
}

function status(ok, label, detail = "") {
  const icon = ok ? "PASS" : "FAIL"
  console.log(`[${icon}] ${label}${detail ? ` — ${detail}` : ""}`)
  return ok
}

const results = []

async function testDeepSeek() {
  const key = process.env.DEEPSEEK_API_KEY
  if (!key) {
    results.push(status(false, "DeepSeek API", "DEEPSEEK_API_KEY not set"))
    return
  }

  try {
    const res = await fetch(`${process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com"}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.LLM_MODEL ?? "deepseek-chat",
        messages: [{ role: "user", content: 'Reply with JSON only: {"ok":true}' }],
        max_tokens: 20,
        temperature: 0,
        response_format: { type: "json_object" },
      }),
    })

    const body = await res.text()
    if (!res.ok) {
      results.push(status(false, "DeepSeek API", `HTTP ${res.status}: ${body.slice(0, 200)}`))
      return
    }

    const json = JSON.parse(body)
    const content = json.choices?.[0]?.message?.content
    results.push(status(true, "DeepSeek API", `model=${json.model ?? "deepseek-chat"}, reply=${content?.slice(0, 60)}`))
  } catch (err) {
    results.push(status(false, "DeepSeek API", err instanceof Error ? err.message : String(err)))
  }
}

async function testBitrefillMcp() {
  const apiKey = process.env.BITREFILL_API_KEY
  const mcpUrl = process.env.BITREFILL_MCP_URL ?? "https://api.bitrefill.com/mcp"

  if (!apiKey) {
    results.push(status(false, "Bitrefill MCP", "BITREFILL_API_KEY not set"))
    return
  }

  try {
    const { BitrefillMCPClient } = await import("@agentpay/agent-core")
    const client = new BitrefillMCPClient({ mcpUrl, apiKey })
    await client.connect()
    const products = await client.searchProducts("uber gift card", "US")
    await client.close()

    if (!products.length) {
      results.push(status(false, "Bitrefill MCP", "connected but search returned 0 products"))
      return
    }

    const sample = products[0]
    results.push(
      status(
        true,
        "Bitrefill MCP",
        `${products.length} results; first="${sample.name}" ($${sample.price} ${sample.currency})`,
      ),
    )
  } catch (err) {
    results.push(status(false, "Bitrefill MCP", err instanceof Error ? err.message : String(err)))
  }
}

async function testLiveKit() {
  const url = process.env.LIVEKIT_URL
  const apiKey = process.env.LIVEKIT_API_KEY
  const apiSecret = process.env.LIVEKIT_API_SECRET

  if (!url || !apiKey || !apiSecret) {
    results.push(status(false, "LiveKit", "LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET incomplete"))
    return
  }

  try {
    const { AccessToken, RoomServiceClient } = await import("livekit-server-sdk")

    const token = new AccessToken(apiKey, apiSecret, { identity: "connectivity-test", ttl: "1m" })
    token.addGrant({ roomJoin: true, room: "agentpay-test" })
    const jwt = await token.toJwt()
    if (!jwt) throw new Error("Failed to mint JWT")

    const httpUrl = url.replace(/^wss:/, "https:").replace(/^ws:/, "http:")
    const rooms = new RoomServiceClient(httpUrl, apiKey, apiSecret)
    await rooms.listRooms()

    results.push(status(true, "LiveKit", `JWT ok; listRooms succeeded (${mask(apiKey)})`))
  } catch (err) {
    results.push(status(false, "LiveKit", err instanceof Error ? err.message : String(err)))
  }
}

async function testBaseRpc() {
  const rpc = process.env.GUARDRAIL_RPC_URL ?? process.env.BASE_SEPOLIA_RPC ?? "https://sepolia.base.org"
  try {
    const res = await fetch(rpc, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", method: "eth_blockNumber", params: [], id: 1 }),
    })
    const json = await res.json()
    if (json.error) throw new Error(json.error.message)
    const block = parseInt(json.result, 16)
    results.push(status(true, "Base Sepolia RPC", `block #${block}`))
  } catch (err) {
    results.push(status(false, "Base Sepolia RPC", err instanceof Error ? err.message : String(err)))
  }
}

function reportConfig() {
  console.log("\n=== AgentPay integration test ===\n")
  console.log("Config snapshot (masked):")
  console.log(`  DEEPSEEK_API_KEY:     ${mask(process.env.DEEPSEEK_API_KEY)}`)
  console.log(`  BITREFILL_API_KEY:    ${mask(process.env.BITREFILL_API_KEY)}`)
  console.log(`  BITREFILL_MCP_URL:    ${process.env.BITREFILL_MCP_URL ?? "(default)"}`)
  console.log(`  AGENT_PRIVATE_KEY:    ${process.env.AGENT_PRIVATE_KEY ? mask(process.env.AGENT_PRIVATE_KEY) : "(not set — demo mode)"}`)
  console.log(`  GUARDRAIL_ADDRESS:    ${process.env.GUARDRAIL_ADDRESS || "(not set — demo guardrail)"}`)
  console.log(`  LIVEKIT_URL:          ${process.env.LIVEKIT_URL ?? "(not set)"}`)
  console.log(`  LIVEKIT_API_KEY:      ${mask(process.env.LIVEKIT_API_KEY)}`)
  console.log()

  const webEnv = resolve(root, "apps/web/.env.local")
  const rootHasDeepSeek = existsSync(resolve(root, ".env")) && readFileSync(resolve(root, ".env"), "utf8").includes("DEEPSEEK_API_KEY=sk-")
  const webEnvText = existsSync(webEnv) ? readFileSync(webEnv, "utf8") : ""
  const webMissingDeepSeek = webEnvText.includes("DEEPSEEK_API_KEY=\n") || /DEEPSEEK_API_KEY=\s*$/.test(webEnvText)

  if (rootHasDeepSeek && webMissingDeepSeek) {
    console.log("WARN: DEEPSEEK_API_KEY is set in root .env but empty in apps/web/.env.local")
    console.log("      Next.js only reads apps/web/.env.local — copy the key there for live mode.\n")
  }
}

reportConfig()
await testDeepSeek()
await testBitrefillMcp()
await testLiveKit()
await testBaseRpc()

const passed = results.filter(Boolean).length
const failed = results.length - passed
console.log(`\nSummary: ${passed}/${results.length} passed${failed ? `, ${failed} failed` : ""}`)

if (failed > 0) process.exit(1)
