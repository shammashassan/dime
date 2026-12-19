import RouteLoading from "./loading"
import { Suspense } from "react"
import type { Metadata } from "next"
import { requirePageAuth } from "@/lib/auth-guard"
import { getAllWalletsIncludingArchived } from "@/lib/queries/wallets"
import { getLoans, getActiveBaseCurrency } from "@/lib/queries/loans"
import { getAssetsAndValuationsForScope } from "@/lib/queries/assets"
import { getPortfolioHoldings } from "@/lib/queries/investments"
import { getNetWorthHistorySources } from "@/lib/queries/net-worth"
import { getCurrencyConverter } from "@/lib/currency"
import { calculateNetWorthHistory } from "@/lib/calculations/net-worth"
import { generateNetWorthOverviewViewModel } from "@/lib/calculations/net-worth-viewmodel"
import { getPrivateFinancialScope } from "@/lib/scope"
import { serializeData } from "@/lib/utils"
import { subMonths, startOfMonth, eachDayOfInterval, startOfDay } from "date-fns"
import { NetWorthOverview } from "@/components/net-worth/net-worth-overview"
import { Wallet, Loan, Asset } from "@/types"

export const metadata: Metadata = {
  title: "Net Worth",
  description: "Track your total assets, liabilities, and net worth growth over time.",
}

async function NetWorthPageContent() {
  const [session, scope] = await Promise.all([
    requirePageAuth(),
    getPrivateFinancialScope(),
  ])
  const userId = session.user.id

  const [wallets, loans, { assets, valuations }, baseCurrency, investmentHoldings] = await Promise.all([
    getAllWalletsIncludingArchived(userId),
    getLoans(),
    getAssetsAndValuationsForScope(),
    getActiveBaseCurrency(),
    getPortfolioHoldings(),
  ])

  const loanIds = loans.map((l) => l._id.toString())
  const { repayments, transactions } = await getNetWorthHistorySources({
    userId,
    organizationId: scope.organizationId,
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

  const serializedViewModel = serializeData(viewModel)
  const serializedHistory = serializeData(history)

  return (
    <NetWorthOverview
      viewModel={serializedViewModel}
      historyData={serializedHistory}
      assets={serialized.assets}
    />
  )
}

export default function NetWorthPage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <NetWorthPageContent />
    </Suspense>
  )
}
