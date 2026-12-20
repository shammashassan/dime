import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { subMonths, startOfMonth, eachDayOfInterval, startOfDay } from "date-fns"
import { loanRepaymentsCollection, transactionsCollection } from "@/lib/db/collections"
import { fetchAllWalletsIncludingArchived, getAllWalletsIncludingArchived } from "./wallets"
import { fetchLoans, fetchActiveBaseCurrency, getLoans, getActiveBaseCurrency } from "./loans"
import { fetchAssetsAndValuationsForScope, getAssetsAndValuationsForScope } from "./assets"
import { getPreferences } from "./preferences"
import { fetchPortfolioHoldings, getPortfolioHoldings } from "./investments"
import { calculateCurrentNetWorth, calculateNetWorthHistory } from "@/lib/calculations/net-worth"
import { generateNetWorthOverviewViewModel } from "@/lib/calculations/net-worth-viewmodel"
import { getCurrencyConverter } from "@/lib/currency"
import { getPrivateFinancialScope } from "@/lib/scope"
import { serializeData } from "@/lib/utils"
import type { LoanRepayment, Transaction, Wallet, Loan, Asset } from "@/types"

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

async function fetchNetWorthPageData(userId: string, orgId?: string | null) {
  "use cache"
  cacheTag(
    `net-worth-${userId}`,
    `wallets-${userId}`,
    `loans-${userId}`,
    `assets-${userId}`,
    `investments-${userId}`,
    `transactions-${userId}`,
    `preferences-${userId}`,
    `dashboard-${userId}`
  )
  cacheLife("minutes")

  const [wallets, loans, { assets, valuations }, baseCurrency, investmentHoldings] = await Promise.all([
    fetchAllWalletsIncludingArchived(userId, orgId),
    fetchLoans(userId, orgId),
    fetchAssetsAndValuationsForScope(userId, orgId),
    fetchActiveBaseCurrency(userId),
    fetchPortfolioHoldings(userId, orgId),
  ])

  const loanIds = loans.map((l) => l._id.toString())
  const { repayments, transactions } = await getNetWorthHistorySources({
    userId,
    organizationId: orgId,
    loanIds,
  })

  const serialized = serializeData({
    wallets,
    loans,
    repayments,
    transactions,
    assets,
    valuations,
    investmentHoldings,
  })

  const sourceCurrencies = Array.from(
    new Set([
      ...serialized.wallets.map((w: Wallet) => w.currency),
      ...serialized.loans.map((l: Loan) => l.currency),
      ...serialized.assets.map((a: Asset) => a.currency),
    ])
  )

  const convert = await getCurrencyConverter(baseCurrency, sourceCurrencies)

  const historyStart = startOfMonth(subMonths(new Date(), 5))
  const dates: Date[] = eachDayOfInterval({
    start: historyStart,
    end: startOfDay(new Date()),
  })

  const history = calculateNetWorthHistory({
    wallets: serialized.wallets,
    transactions: serialized.transactions,
    loans: serialized.loans,
    repayments: serialized.repayments,
    assets: serialized.assets,
    valuations: serialized.valuations,
    investmentHoldings: serialized.investmentHoldings,
    convert,
    dates,
  })

  const viewModel = generateNetWorthOverviewViewModel({
    wallets: serialized.wallets,
    loans: serialized.loans,
    assets: serialized.assets,
    valuations: serialized.valuations,
    repayments: serialized.repayments,
    transactions: serialized.transactions,
    investmentHoldings: serialized.investmentHoldings,
    convert,
    baseCurrency,
    history,
  })

  return serializeData({
    viewModel,
    historyData: history,
    assets: serialized.assets,
  })
}

export const getNetWorthPageData = cache(async () => {
  const scope = await getPrivateFinancialScope()
  return fetchNetWorthPageData(scope.userId, scope.organizationId)
})
