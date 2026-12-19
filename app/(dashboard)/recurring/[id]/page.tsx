import type * as React from "react"
import RouteLoading from "./loading"
import { Suspense } from "react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Recurring Rule Details",
  description: "View recurring transaction schedule, past occurrences, and billing status.",
}
import { notFound } from "next/navigation"
import { requirePageAuth } from "@/lib/auth-guard"
import { getRecurringRuleById } from "@/lib/queries/recurring"
import { getFilteredTransactions } from "@/lib/queries/transactions"
import { getBillInstancesByRuleId } from "@/lib/queries/bills"
import { getWallets } from "@/lib/queries/wallets"
import { getCategories } from "@/lib/queries/categories"
import { serializeData } from "@/lib/utils"
import { RecurringDetails } from "@/components/recurring/recurring-details"


interface PageProps {
  params: Promise<{ id: string }>
}

async function RecurringDetailPageContent({ params }: PageProps) {
  const { id } = await params
  const session = await requirePageAuth()
  const userId = session.user.id

  const rule = await getRecurringRuleById(userId, id)
  if (!rule) {
    notFound()
  }

  const isBill = rule.kind === "bill"

  // Fetch relevant history
  const historyData = await Promise.all([
    isBill ? getBillInstancesByRuleId(id) : getFilteredTransactions(userId, { recurringId: id }, { limit: 50 }),
    getWallets(userId),
    getCategories(userId)
  ])

  const history = historyData[0]
  const wallets = historyData[1]
  const categories = historyData[2]

  return (
    <RecurringDetails
      rule={serializeData(rule)}
      history={serializeData(history)}
      wallets={serializeData(wallets)}
      categories={serializeData(categories)}
    />
  )
}


export default function RecurringDetailPage(props: React.ComponentProps<typeof RecurringDetailPageContent>) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <RecurringDetailPageContent {...props} />
    </Suspense>
  )
}
