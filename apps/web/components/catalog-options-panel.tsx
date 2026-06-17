// AgentPay UI — interactive Bitrefill catalog browse results
"use client"

import { ArrowRight, ShoppingBag } from "lucide-react"
import { cn } from "@/lib/utils"
import type { CatalogOption } from "@/types"

interface CatalogOptionsPanelProps {
  options: CatalogOption[]
  searchQuery?: string
  isProcessing: boolean
  onSelect: (option: CatalogOption) => void
}

function formatCategory(category: string) {
  return category.replace(/-/g, " ")
}

export function CatalogOptionsPanel({
  options,
  searchQuery,
  isProcessing,
  onSelect,
}: CatalogOptionsPanelProps) {
  return (
    <div className="flex flex-col border border-foreground/15 bg-card">
      <div className="border-b border-foreground/15 px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="label-mono text-primary">Catalog</span>
          <h2 className="text-sm font-semibold tracking-tight">Pick a product</h2>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {searchQuery
            ? `Results for “${searchQuery}” from Bitrefill. Click to buy — no charge until you confirm.`
            : "Results from Bitrefill. Click to buy — no charge until you confirm."}
        </p>
      </div>

      <div className="flex flex-col divide-y divide-foreground/10">
        {options.map((option, i) => {
          const hasPrice = option.price && Number(option.price) > 0
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onSelect(option)}
              disabled={isProcessing}
              className={cn(
                "group flex items-start gap-4 px-5 py-4 text-left transition-colors",
                "hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent",
              )}
            >
              <span className="label-mono mt-0.5 shrink-0 text-muted-foreground">
                {String(i + 1).padStart(2, "0")}
              </span>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-snug">{option.name}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span className="border border-foreground/20 bg-secondary px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                    {formatCategory(option.category)}
                  </span>
                  {hasPrice && (
                    <span className="font-mono text-xs text-foreground">
                      from {option.price} {option.currency}
                    </span>
                  )}
                </div>
              </div>

              <span className="mt-0.5 flex shrink-0 items-center gap-1 text-xs font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100 group-disabled:opacity-0">
                Buy
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </span>
            </button>
          )
        })}
      </div>

      {options.length === 0 && (
        <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
          <div className="flex size-11 items-center justify-center border border-foreground/20 bg-secondary">
            <ShoppingBag className="size-5 text-muted-foreground" aria-hidden="true" />
          </div>
          <p className="mt-4 text-sm font-medium">No matches</p>
          <p className="mt-1 max-w-[14rem] text-pretty text-xs leading-relaxed text-muted-foreground">
            Try a broader search term or different product name.
          </p>
        </div>
      )}
    </div>
  )
}
