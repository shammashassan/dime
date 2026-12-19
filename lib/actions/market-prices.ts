"use server"

import { requireApprovedUser } from "@/lib/auth-guard"
import { getPortfolioHoldings } from "@/lib/queries/investments"
import { syncHoldingPrices } from "@/lib/services/market-prices"
import { searchMarketTickers, type TickerSearchResult } from "@/lib/services/ticker-search"
import { revalidateTag } from "next/cache"
import { after } from "next/server"

export async function syncMarketPricesAction(): Promise<{
  success: boolean
  updatedCount: number
  symbols?: string[]
  error?: string
}> {
  try {
    const session = await requireApprovedUser()
    const userId = session.user.id

    const holdings = await getPortfolioHoldings()
    if (holdings.length === 0) {
      return { success: true, updatedCount: 0 }
    }

    const holdingInputs = holdings.map((h) => ({
      holdingId: h._id.toString(),
      symbol: h.symbol,
      assetType: h.assetType,
      currency: h.currency,
    }))

    // Move slow external HTTP market price sync off the critical response path
    after(async () => {
      try {
        await syncHoldingPrices(holdingInputs)
        revalidateTag(`investments-${userId}`, "max")
        revalidateTag(`net-worth-${userId}`, "max")
        revalidateTag(`dashboard-${userId}`, "max")
      } catch (err: unknown) {
        console.error("Background market price sync failed:", err)
      }
    })

    return {
      success: true,
      updatedCount: holdings.length,
      symbols: holdings.map((h) => h.symbol),
    }
  } catch (err: unknown) {
    return {
      success: false,
      updatedCount: 0,
      error: (err as { message?: string })?.message || "Failed to synchronize market prices",
    }
  }
}

export async function searchMarketTickersAction(
  query: string
): Promise<{ success: boolean; results: TickerSearchResult[]; error?: string }> {
  try {
    await requireApprovedUser()
    const results = await searchMarketTickers(query)
    return { success: true, results }
  } catch (err: unknown) {
    return {
      success: false,
      results: [],
      error: (err as { message?: string })?.message || "Failed to search market tickers",
    }
  }
}
