# AgentPay

**Buy digital goods with a sentence.** AgentPay is a demo shopping agent for [Bitrefill](https://www.bitrefill.com) — gift cards, eSIMs, and more — with optional USDC payments (x402) and on-chain spending limits.

Type what you want → the agent searches Bitrefill → you pick a product → it pays and returns your redemption code.

Built for the Bitrefill × Purchase 2026 hackathon.

**Live demo:** [github.com/umairtufail/agentpay](https://github.com/umairtufail/agentpay)

---

## What you need

| Tool | Version | Required? |
|------|---------|-----------|
| [Node.js](https://nodejs.org) | 18+ | Yes |
| npm | 9+ | Yes |
| [Python](https://www.python.org) | 3.11+ | Only for LiveKit voice |
| Bitrefill API key | — | For real catalog & purchases |
| DeepSeek API key | — | For live intent parsing |

**No wallet? No problem.** The app runs in **demo mode** with zero API keys — simulated purchases still stream through the UI.

---

## Quick start (5 minutes)

### 1. Clone and install

```bash
git clone https://github.com/umairtufail/agentpay.git
cd agentpay
npm install
npm run build --workspace=@agentpay/agent-core
```

### 2. Configure environment

```bash
cd apps/web
cp .env.example .env.local
```

Open `.env.local` and add at minimum:

```bash
DEEPSEEK_API_KEY=your_key_here
BITREFILL_API_KEY=your_bitrefill_key
BITREFILL_PAYMENT_METHOD=balance
BITREFILL_BALANCE_CURRENCY=EUR
```

> **Tip:** With Bitrefill **balance** mode you can use hackathon test credits — no crypto wallet needed. Set `AGENT_PRIVATE_KEY` only if you want on-chain x402 payments.

### 3. Start the app

From the repo root:

```bash
npm run dev
```

Or from `apps/web`:

```bash
npm run dev
```

Open **http://localhost:3000**

### 4. Try it

**Browse the catalog** (no purchase):

```
Are there any Amazon vouchers in Germany?
```

Click a product in the panel on the right to buy.

**Buy directly:**

```
Buy me a $50 Uber gift card
```

**Run a demo scenario** — click any card under “02 / Demos”.

---

## How it works

```
You type or speak a request
        ↓
Agent understands: browse vs buy
        ↓
Bitrefill catalog search (live) or simulation (demo)
        ↓
Spend guardrail check ($100/day limit)
        ↓
Payment (Bitrefill balance or x402 USDC on Base)
        ↓
Redemption code in the receipt panel
```

---

## Modes

| Mode | When it runs | What happens |
|------|----------------|--------------|
| **Demo** | No API keys | Simulated search, guardrails, and receipt |
| **Live** | `DEEPSEEK_API_KEY` + `BITREFILL_API_KEY` | Real Bitrefill catalog and purchases |
| **On-chain guardrails** | `GUARDRAIL_ADDRESS` + RPC + `AGENT_ADDRESS` | Reads limits from your Solidity contract |

The header badge shows **Demo** or **Live**.

---

## Voice (optional)

**Easiest:** browser speech — works in Chrome/Edge, no extra setup.

```bash
# in apps/web/.env.local
NEXT_PUBLIC_VOICE_MODE=browser
```

**Advanced:** LiveKit realtime voice (needs Python worker):

```bash
cd services/voice-agent
py -3.11 -m venv .venv
.venv\Scripts\activate          # Windows
pip install -r requirements.txt
python agent.py dev
```

Add `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` to `apps/web/.env.local`. See [services/voice-agent/README.md](services/voice-agent/README.md).

---

## Environment variables

All web app secrets go in **`apps/web/.env.local`** (Next.js does not read the repo root `.env`).

| Variable | Purpose |
|----------|---------|
| `DEEPSEEK_API_KEY` | Intent parsing (browse vs buy, country, product) |
| `BITREFILL_API_KEY` | Catalog search and purchases |
| `BITREFILL_PAYMENT_METHOD` | `balance` (test credits) or `x402` (on-chain USDC) |
| `BITREFILL_BALANCE_CURRENCY` | e.g. `EUR` for Bitrefill account credits |
| `AGENT_PRIVATE_KEY` | Only for x402 payments |
| `GUARDRAIL_ADDRESS` | Optional on-chain spend limit contract |
| `LIVEKIT_*` | Optional realtime voice |

Full template: [apps/web/.env.example](apps/web/.env.example)

---

## Project structure

```
agentpay/
├── apps/web/              # Next.js UI + API routes
├── packages/agent-core/   # Bitrefill client, intent parser
├── packages/x402-payment/ # x402 USDC payments
├── contracts/             # Solidity spend guardrail
├── services/voice-agent/  # Python LiveKit voice worker
└── tests/promptfoo/       # Prompt security tests
```

---

## Common issues

**“Looking for amazon in US” when I asked for Germany**  
Fixed in latest version — restart dev server after `git pull`. Germany queries use `amazon.de` and country `DE`.

**“fetch failed” on catalog search**  
Usually a temporary network issue. Retry, or check VPN/firewall for `api.bitrefill.com`.

**Voice agent crashes on Windows (`onnxruntime` DLL)**  
```bash
pip install "onnxruntime==1.19.2" --force-reinstall
```

**Changes to `packages/agent-core` not showing**  
```bash
npm run build --workspace=@agentpay/agent-core
# restart npm run dev
```

---

## Scripts

```bash
npm run dev              # Start web app
npm run build            # Production build
npm run contract:test    # Hardhat guardrail tests
npm run promptfoo:eval   # LLM security evals (needs DEEPSEEK_API_KEY)
npm run voice:dev        # LiveKit voice worker
```

---

## Contracts

```bash
cd contracts
npm install
npm test
```

Deploy to Base Sepolia (needs `PRIVATE_KEY` in root `.env`):

```bash
npm run contract:deploy:sepolia
```

---

## License

Hackathon demo — use and adapt as needed.

**Stack:** Next.js · TypeScript · Bitrefill MCP · x402 · Base · USDC · LiveKit
