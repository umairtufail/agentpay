// AgentPay UI — "Funktional" redesign (Dieter Rams / Swiss typographic)

interface Metric {
  index: string
  label: string
  value: string
  hint: string
}

const metrics: Metric[] = [
  {
    index: "01",
    label: "Payment rail",
    value: "x402",
    hint: "Gasless USDC on Base",
  },
  {
    index: "02",
    label: "Catalog",
    value: "Bitrefill",
    hint: "eSIMs, gift cards & more",
  },
  {
    index: "03",
    label: "Spend guardrail",
    value: "$100 / day",
    hint: "Enforced on-chain",
  },
  {
    index: "04",
    label: "Time to receipt",
    value: "~5s",
    hint: "Zero checkout clicks",
  },
]

export function MetricsStrip() {
  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6" aria-label="Product specifications">
      <div className="grid grid-cols-2 border border-foreground/15 lg:grid-cols-4">
        {metrics.map((m, i) => (
          <div
            key={m.label}
            className={[
              "p-5",
              // Hairline dividers between cells, Swiss grid style
              i % 2 === 1 ? "border-l border-foreground/15" : "",
              i < 2 ? "border-b border-foreground/15 lg:border-b-0" : "",
              i >= 1 ? "lg:border-l lg:border-foreground/15" : "",
            ].join(" ")}
          >
            <div className="flex items-baseline justify-between">
              <span className="label-mono text-muted-foreground">{m.label}</span>
              <span className="label-mono text-primary">{m.index}</span>
            </div>
            <p className="mt-3 font-mono text-2xl font-semibold tracking-tight">{m.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{m.hint}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
