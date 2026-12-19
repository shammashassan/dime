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
import { fetchFinancialHealthData } from "./financial-health"
import { serializeData } from "@/lib/utils"
import {
  Transaction,
  LoanRepayment,
  CoachOverviewData,
  CoachMessage,
  SerializedCoachMessage,
} from "@/types"
import {
  analyzeEmergencyFund,
  analyzeDebtPayoff,
  analyzeGoalAcceleration,
  analyzeSubscriptionTrimming,
  analyzeBudgetTuning,
  synthesizeCoachStrategies,
  generateDeterministicBriefing,
} from "@/lib/calculations/coach"

async function fetchCoachOverviewData(
  userId: string,
  orgId?: string | null
): Promise<CoachOverviewData> {
  "use cache"
  cacheTag(
    `dashboard-${userId}`,
    `transactions-${userId}`,
    `wallets-${userId}`,
    `budgets-${userId}`,
    `recurring-${userId}`,
    `loans-${userId}`,
    `goals-${userId}`,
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
    exchangeRates,
    healthData,
  ] = await Promise.all([
    fetchAllWalletsIncludingArchived(userId, orgId),
    fetchBudgetsWithSpending(userId, orgId),
    fetchActiveRecurringRules(userId, orgId),
    fetchLoans(userId, orgId),
    fetchGoals(userId, orgId),
    getExchangeRates(targetCurrency),
    fetchFinancialHealthData(userId, orgId),
  ])

  // Fetch transactions from the past 180 days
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

  // Fetch recent chat messages for this user/scope (within 30 days retention window)
  const messagesColl = await getCollection<CoachMessage>("coach_messages")
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
  const rawMessages = await messagesColl
    .find({
      userId,
      ...(orgId ? { organizationId: orgId } : {}),
      createdAt: { $gte: thirtyDaysAgo },
    })
    .sort({ createdAt: -1 })
    .limit(20)
    .toArray()

    const recentChatMessages: SerializedCoachMessage[] = rawMessages.reverse().map((m) => ({
      _id: m._id.toString(),
      userId: m.userId,
      organizationId: m.organizationId || null,
      role: m.role,
      content: m.content,
      createdAt: m.createdAt instanceof Date ? m.createdAt.toISOString() : new Date(m.createdAt).toISOString(),
    }))

    // Run deterministic calculation engines (0 external API calls)
    const emergencyFund = analyzeEmergencyFund({
      wallets,
      transactions,
      targetCurrency,
      exchangeRates,
    })

    const debtComparison = analyzeDebtPayoff({
      loans,
      repayments,
      extraMonthlyPaymentCents: 10000,
      targetCurrency,
      exchangeRates,
    })

    const goalAccelerations = analyzeGoalAcceleration({
      goals,
      targetCurrency,
      exchangeRates,
    })

    const subscriptionStats = analyzeSubscriptionTrimming({
      recurringRules,
      targetCurrency,
      exchangeRates,
    })

    const budgetStats = analyzeBudgetTuning({
      budgets,
      transactions,
      targetCurrency,
      exchangeRates,
    })

    const strategies = synthesizeCoachStrategies({
      emergencyFund,
      debtComparison,
      goalAccelerations,
      subscriptionStats,
      budgetStats,
      currency: targetCurrency,
    })

    const summaryBrief = generateDeterministicBriefing({
      strategies,
      emergencyFund,
      debtComparison,
      currency: targetCurrency,
    })

    // Compute active goals on track ratio
    const activeGoals = goalAccelerations
    const onTrackGoals = activeGoals.filter((g) => g.status !== "behind").length

    return serializeData({
      metrics: {
        emergencyRunwayMonths: emergencyFund.currentRunwayMonths,
        monthsToDebtFree: debtComparison ? debtComparison.currentPayoffMonths : null,
        potentialMonthlyOptimizationCents: strategies.reduce(
          (acc, s) => acc + (s.details?.monthlyBenefitCents || 0),
          0
        ),
        goalsOnTrackRatio: {
          onTrack: onTrackGoals,
          total: activeGoals.length,
        },
        healthScore: healthData.overallScore,
      },
      summaryBrief,
      strategies,
      emergencyFund,
      debtComparison,
      goalAccelerations,
      recentChatMessages,
      targetCurrency,
    })
}

export const getCoachOverviewData = cache(
  async (userId: string): Promise<CoachOverviewData> => {
    const scope = await getPrivateFinancialScope()
    return fetchCoachOverviewData(userId, scope.organizationId)
  }
)
