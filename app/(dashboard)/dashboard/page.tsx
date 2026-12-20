import { Suspense } from "react"
import type { Metadata } from "next"
import { requirePageAuth } from "@/lib/auth-guard"
import { getPrivateFinancialScope } from "@/lib/scope"
import { getPreferences } from "@/lib/queries/preferences"
import { getWallets } from "@/lib/queries/wallets"
import { getCategories } from "@/lib/queries/categories"
import { getContacts, getOwedSummaries } from "@/lib/queries/loans"
import { getGoals } from "@/lib/queries/goals"
import { getDashboardFocusCounts, getMonthlyCashFlowTotals } from "@/lib/queries/dashboard"
import { getDailyIncomeExpenseTrend, getCategoryBreakdown } from "@/lib/queries/reports"
import { getSpendingHeatmapData } from "@/lib/queries/heatmaps"
import { getFinancialHealthScore } from "@/lib/queries/financial-health"
import { getNetWorthSummary } from "@/lib/queries/net-worth"
import { getLatestCompletedMonthSummary } from "@/lib/queries/monthly-review"
import { DashboardHeader } from "@/components/dashboard/dashboard-header"
import { DashboardBento } from "@/components/dashboard/dashboard-bento"
import { serializeData } from "@/lib/utils"
import { DashboardHeaderSkeleton, DashboardBodySkeleton } from "./loading"

export const metadata: Metadata = {
  title: "Dashboard",
  description: "High-density overview of your finances, cash flow, and financial health.",
}

async function DashboardHeaderSection() {
  const [session, scope] = await Promise.all([
    requirePageAuth(),
    getPrivateFinancialScope(),
  ])

  return (
    <DashboardHeader
      userName={session.user.name || "User"}
      scopeName={scope.isOrganization ? "Team" : "Personal"}
      isOrganization={scope.isOrganization}
    />
  )
}

async function DashboardBodySection() {
  const session = await requirePageAuth()
  const userId = session.user.id

  const [
    prefs,
    wallets,
    categories,
    contacts,
    goals,
    owedSummary,
    focusCounts,
    trendData,
    categoryBreakdown,
    healthScoreData,
    netWorthData,
    heatmapData,
    latestMonthSummary,
  ] = await Promise.all([
    getPreferences(userId),
    getWallets(userId),
    getCategories(userId),
    getContacts(),
    getGoals(userId),
    getOwedSummaries(),
    getDashboardFocusCounts(userId),
    getDailyIncomeExpenseTrend(userId),
    getCategoryBreakdown(userId),
    getFinancialHealthScore(userId),
    getNetWorthSummary(userId),
    getSpendingHeatmapData(userId, { timeframe: "trailing-12" }),
    getLatestCompletedMonthSummary(userId),
  ])

  const targetCurrency = prefs?.defaultCurrency || "USD"

  const { monthlyInflow, monthlyOutflow } = await getMonthlyCashFlowTotals(trendData)

  const topRec = healthScoreData.recommendations?.[0]
  const topRecommendation = topRec
    ? {
        title: topRec.title,
        potentialPoints: topRec.potentialPoints,
        actionPath: topRec.actionUrl || "/health",
      }
    : undefined

  return (
    <DashboardBento
      latestMonthSummary={serializeData(latestMonthSummary)}
      wallets={serializeData(wallets)}
      categories={serializeData(categories)}
      contacts={serializeData(contacts)}
      goals={serializeData(goals)}
      focusCounts={focusCounts}
      owedSummary={owedSummary}
      healthScore={healthScoreData.overallScore}
      healthTier={healthScoreData.tier}
      pillars={serializeData(healthScoreData.pillars)}
      topRecommendation={topRecommendation}
      netWorth={netWorthData.currentNetWorth}
      monthlyInflow={monthlyInflow}
      monthlyOutflow={monthlyOutflow}
      trendData={trendData}
      heatmapDays={serializeData(heatmapData.days)}
      heatmapHabits={serializeData(heatmapData.habits)}
      categoryBreakdown={categoryBreakdown}
      userId={userId}
      targetCurrency={targetCurrency}
      defaultWalletId={prefs?.defaultWalletId}
    />
  )
}

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-6 w-full max-w-7xl mx-auto">
      <Suspense fallback={<DashboardHeaderSkeleton />}>
        <DashboardHeaderSection />
      </Suspense>
      <Suspense fallback={<DashboardBodySkeleton />}>
        <DashboardBodySection />
      </Suspense>
    </div>
  )
}
