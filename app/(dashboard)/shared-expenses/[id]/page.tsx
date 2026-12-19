import type * as React from "react"
import { Suspense } from "react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import SharedExpenseDetailLoading from "./loading"
import { requirePageAuth } from "@/lib/auth-guard"
import { getPrivateFinancialScope } from "@/lib/scope"
import { getSharedExpenseDetails } from "@/lib/queries/shared-expenses"
import { SharedExpenseDetails } from "@/components/shared-expenses/shared-expense-details"

export const metadata: Metadata = {
  title: "Shared Expense Details",
  description: "Detailed breakdown of participant shares, payments, and settlements.",
}

async function SharedExpenseDetailsPageContent({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const [session, scope] = await Promise.all([
    requirePageAuth(),
    getPrivateFinancialScope(),
  ])

  const details = await getSharedExpenseDetails({
    userId: session.user.id,
    expenseId: id,
    organizationId: scope.organizationId,
  })

  if (!details) {
    notFound()
  }

  return (
    <SharedExpenseDetails
      expense={details.expense}
      settlements={details.settlements}
      currentUserId={session.user.id}
      currentUserName={session.user.name}
      contacts={details.contacts}
      wallets={details.wallets}
    />
  )
}

export default function SharedExpenseDetailsPage(
  props: React.ComponentProps<typeof SharedExpenseDetailsPageContent>
) {
  return (
    <Suspense fallback={<SharedExpenseDetailLoading />}>
      <SharedExpenseDetailsPageContent {...props} />
    </Suspense>
  )
}
