import { readFileSync, existsSync } from "node:fs"
import { resolve, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js"
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js"

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, "..")

function loadEnvFile(path) {
  if (!existsSync(path)) return
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const eq = trimmed.indexOf("=")
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    const value = trimmed.slice(eq + 1).trim()
    if (!process.env[key]) process.env[key] = value
  }
}

loadEnvFile(resolve(root, ".env"))
loadEnvFile(resolve(root, "apps/web/.env.local"))

const apiKey = process.env.BITREFILL_API_KEY
const url = new URL(process.env.BITREFILL_MCP_URL ?? "https://api.bitrefill.com/mcp")
const headers = { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` }

const client = new Client({ name: "AgentPay-debug", version: "1.0.0" })

try {
  const transport = new StreamableHTTPClientTransport(url, { requestInit: { headers } })
  await client.connect(transport)
  console.log("transport: streamable HTTP")
} catch (e) {
  console.log("streamable HTTP failed:", e.message)
  const transport = new SSEClientTransport(url, {
    requestInit: { headers },
    eventSourceInit: {
      fetch: (input, init) => fetch(input, { ...init, headers: { ...init?.headers, ...headers } }),
    },
  })
  await client.connect(transport)
  console.log("transport: SSE fallback")
}

const tools = await client.listTools()
console.log("\nTools:", tools.tools.map((t) => t.name).join(", "))

for (const query of ["uber", "esim japan", "amazon"]) {
  const result = await client.callTool({ name: "search-products", arguments: { query, country: "US" } })
  console.log(`\n--- search "${query}" ---`)
  console.log(JSON.stringify(result, null, 2).slice(0, 2500))
}

await client.close()
