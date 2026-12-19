import { Suspense } from "react"
import type { Metadata } from "next"
import { requirePageAuth } from "@/lib/auth-guard"
import { getSharedExpensesOverview } from "@/lib/queries/shared-expenses"
import { getWallets } from "@/lib/queries/wallets"
import { SharedExpensesClient } from "@/components/shared-expenses/shared-expenses-client"
import { getPrivateFinancialScope } from "@/lib/scope"
import SharedExpensesLoading from "./loading"

export const metadata: Metadata = {
  title: "Shared Expenses",
  description: "Split bills and group expenses fairly, track who paid what, and settle balances easily.",
}

interface SharedExpensesPageProps {
  searchParams: Promise<{ contactId?: string }>
}

async function SharedExpensesContent({ searchParams }: SharedExpensesPageProps) {
  const [session, scope, params] = await Promise.all([
    requirePageAuth(),
    getPrivateFinancialScope(),
    searchParams,
  ])
  const { contactId } = params

  const [overviewData, userWallets] = await Promise.all([
    getSharedExpensesOverview({
      userId: session.user.id,
      userName: session.user.name || "You",
      organizationId: scope.organizationId,
      contactId,
    }),
    getWallets(session.user.id),
  ])

  const serializedWallets = userWallets.map((w) => ({
    id: w._id.toString(),
    name: w.name,
  }))

  return (
    <SharedExpensesClient
      viewModel={overviewData.viewModel}
      contacts={overviewData.contacts}
      wallets={serializedWallets}
      currentUserId={overviewData.currentUserId}
      currentUserName={overviewData.currentUserName}
    />
  )
}

export default function SharedExpensesPage({ searchParams }: SharedExpensesPageProps) {
  return (
    <Suspense fallback={<SharedExpensesLoading />}>
      <SharedExpensesContent searchParams={searchParams} />
    </Suspense>
  )
}
