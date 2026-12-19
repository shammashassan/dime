import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { subMonths, startOfMonth } from "date-fns"
import { loanRepaymentsCollection, transactionsCollection } from "@/lib/db/collections"
import { getAllWalletsIncludingArchived } from "./wallets"
import { getLoans, getActiveBaseCurrency } from "./loans"
import { getAssetsAndValuationsForScope } from "./assets"
import { getPreferences } from "./preferences"
import { getPortfolioHoldings } from "./investments"
import { calculateCurrentNetWorth } from "@/lib/calculations/net-worth"
import { getCurrencyConverter } from "@/lib/currency"
import { serializeData } from "@/lib/utils"
import type { LoanRepayment, Transaction } from "@/types"

export interface NetWorthSummaryData {
  currentNetWorth: number
}

export async function getNetWorthHistorySources({
  userId,
  organizationId,
  loanIds,
}: {
  userId: string
  organizationId?: string | null
  loanIds: string[]
}): Promise<{ repayments: LoanRepayment[]; transactions: Transaction[] }> {
  "use cache"
  cacheTag(`net-worth-${userId}`, `loans-${userId}`, `transactions-${userId}`)
  cacheLife("minutes")

  const filter = organizationId
    ? { organizationId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }

  const [repayments, transactions] = await Promise.all([
    loanIds.length > 0
      ? (loanRepaymentsCollection.find({ loanId: { $in: loanIds } }).toArray() as Promise<LoanRepayment[]>)
      : Promise.resolve([] as LoanRepayment[]),
    transactionsCollection
      .find({
        ...filter,
        date: { $gte: startOfMonth(subMonths(new Date(), 5)) },
      })
      .toArray() as Promise<Transaction[]>,
  ])

  return serializeData({ repayments, transactions })
}

export const getNetWorthSummary = cache(
  async (userId: string): Promise<NetWorthSummaryData> => {
    const [wallets, loans, { assets }, baseCurrency, prefs, investmentHoldings] = await Promise.all([
      getAllWalletsIncludingArchived(userId),
      getLoans(),
      getAssetsAndValuationsForScope(),
      getActiveBaseCurrency(),
      getPreferences(userId),
      getPortfolioHoldings(),
    ])

    const targetCurrency = baseCurrency || prefs.defaultCurrency || "USD"

    const sourceCurrencies = Array.from(
      new Set([
        ...wallets.map((w) => w.currency),
        ...loans.map((l) => l.currency),
        ...assets.map((a) => a.currency),
      ])
    )

    const convert = await getCurrencyConverter(targetCurrency, sourceCurrencies)

    const breakdown = calculateCurrentNetWorth({
      wallets,
      loans,
      assets,
      investmentHoldings,
      convert,
    })

    return {
      currentNetWorth: breakdown.netWorth,
    }
  }
)
