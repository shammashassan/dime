import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { getCollection } from "@/lib/db/collections"
import { getPrivateFinancialScope } from "@/lib/scope"
import { getExchangeRates } from "@/lib/currency"
import { getPreferences } from "./preferences"
import { fetchAllWalletsIncludingArchived } from "./wallets"
import { fetchBudgetsWithSpending } from "./budgets"
import { fetchActiveRecurringRules } from "./recurring"
import { fetchLoans } from "./loans"
import { fetchGoals } from "./goals"
import { fetchAssetsAndValuationsForScope } from "./assets"
import { serializeData } from "@/lib/utils"
import {
  Transaction,
  LoanRepayment,
  InvestmentHolding,
  FinancialHealthData,
} from "@/types"
import { calculateFinancialHealth } from "@/lib/calculations/financial-health"

export async function fetchFinancialHealthData(
  userId: string,
  orgId?: string | null
): Promise<FinancialHealthData> {
  "use cache"
  cacheTag(
    `dashboard-${userId}`,
    `transactions-${userId}`,
    `wallets-${userId}`,
    `budgets-${userId}`,
    `recurring-${userId}`,
    `loans-${userId}`,
    `goals-${userId}`,
    `assets-${userId}`,
    `investments-${userId}`,
    `preferences-${userId}`
  )
  cacheLife("minutes")

  const filter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }

  const prefs = await getPreferences(userId)
  const targetCurrency = prefs.defaultCurrency || "USD"

  const [
    wallets,
    budgets,
    recurringRules,
    loans,
    goals,
    { assets },
    exchangeRates,
  ] = await Promise.all([
    fetchAllWalletsIncludingArchived(userId, orgId),
    fetchBudgetsWithSpending(userId, orgId),
    fetchActiveRecurringRules(userId, orgId),
    fetchLoans(userId, orgId),
    fetchGoals(userId, orgId),
    fetchAssetsAndValuationsForScope(userId, orgId),
    getExchangeRates(targetCurrency),
  ])

  // Fetch transactions from the past 180 days (6 months)
  const transactionsColl = await getCollection<Transaction>("transactions")
  const sixMonthsAgo = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000)
  const transactions = await transactionsColl
    .find({
      ...filter,
      date: { $gte: sixMonthsAgo },
    })
    .sort({ date: -1 })
    .toArray()

  // Fetch loan repayments
  const repaymentsColl = await getCollection<LoanRepayment>("loan_repayments")
  const repayments = await repaymentsColl.find(filter).toArray()

  // Fetch active investment holdings
  const holdingsColl = await getCollection<InvestmentHolding>("investment_holdings")
  const investmentHoldings = await holdingsColl.find({ ...filter, status: "active" }).toArray()

  return serializeData(
    calculateFinancialHealth({
      wallets,
      transactions,
      budgets,
      goals,
      loans,
      repayments,
      recurringRules,
      assets,
      investmentHoldings,
      targetCurrency,
      exchangeRates,
    })
  )
}

export const getFinancialHealthData = cache(
  async (userId: string): Promise<FinancialHealthData> => {
    const scope = await getPrivateFinancialScope()
    return fetchFinancialHealthData(userId, scope.organizationId)
  }
)

export const getFinancialHealthScore = getFinancialHealthData
