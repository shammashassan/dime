import RouteLoading from "./loading"
import { Suspense } from "react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Loans & Debts",
  description: "Track money lent to others and borrowed funds, with repayment schedules and interest.",
}
import { requirePageAuth } from "@/lib/auth-guard"
import { getWallets } from "@/lib/queries/wallets"
import { getLoans, getContacts, getOwedSummaries } from "@/lib/queries/loans"
import { LoansList } from "@/components/loans/loans-list"
import { serializeData } from "@/lib/utils"


async function LoansPageContent() {
  const session = await requirePageAuth()
  const userId = session.user.id

  // Fetch wallets, loans, contacts and summaries in parallel
  const [wallets, loans, contacts, summaries] = await Promise.all([
    getWallets(userId),
    getLoans(),
    getContacts(),
    getOwedSummaries(),
  ])

  return (
    <LoansList
      initialLoans={serializeData(loans)}
      wallets={serializeData(wallets)}
      contacts={serializeData(contacts)}
      summaries={serializeData(summaries)}
    />
  )
}


export default function LoansPage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <LoansPageContent />
    </Suspense>
  )
}
