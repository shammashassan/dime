import RouteLoading from "./loading"
import { Suspense } from "react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Recurring & Subscriptions",
  description: "Manage recurring bills, subscriptions, and scheduled income transactions.",
}
import { requirePageAuth } from "@/lib/auth-guard"
import { getRecurringRules } from "@/lib/queries/recurring"
import { getCategories } from "@/lib/queries/categories"
import { getWallets } from "@/lib/queries/wallets"
import { getBillInstances } from "@/lib/queries/bills"
import { RecurringView } from "@/components/recurring/recurring-view"
import { unstable_rethrow } from "next/navigation"
import { RecurringRule, Category, Wallet, BillInstance } from "@/types"
import { serializeData } from "@/lib/utils"

async function RecurringPageContent() {
  const session = await requirePageAuth()
  const userId = session.user.id

  let rules: RecurringRule[] = []
  let categories: Category[] = []
  let wallets: Wallet[] = []
  let billInstances: BillInstance[] = []

  try {
    const [fetchedRules, fetchedCategories, fetchedWallets, fetchedBills] = await Promise.all([
      getRecurringRules(userId),
      getCategories(userId),
      getWallets(userId),
      getBillInstances()
    ])
    rules = fetchedRules
    categories = fetchedCategories
    wallets = fetchedWallets
    billInstances = fetchedBills
  } catch (error) {
    unstable_rethrow(error)
    console.error("Failed to load recurring rules:", error)
  }

  return (
    <RecurringView
      rules={serializeData(rules)}
      categories={serializeData(categories)}
      wallets={serializeData(wallets)}
      billInstances={serializeData(billInstances)}
    />
  )
}


export default function RecurringPage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <RecurringPageContent />
    </Suspense>
  )
}
