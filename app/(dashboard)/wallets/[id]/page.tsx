import type * as React from "react"
import RouteLoading from "./loading"
import { Suspense } from "react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Wallet Details",
  description: "View account balance history, analytics, and associated transactions.",
}
import { notFound } from "next/navigation"
import { requirePageAuth } from "@/lib/auth-guard"
import { getWalletById, getSingleWalletBalanceDailyHistory } from "@/lib/queries/wallets"
import { getFilteredTransactions } from "@/lib/queries/transactions"
import { getCategories } from "@/lib/queries/categories"
import { WalletDetails } from "@/components/wallets/wallet-details"
import { serializeData } from "@/lib/utils"
import { unstable_rethrow } from "next/navigation"


interface PageProps {
  params: Promise<{ id: string }>
}

async function WalletDetailPageContent({ params }: PageProps) {
  const { id } = await params
  const session = await requirePageAuth()
  const userId = session.user.id

  let wallet
  let history
  let transactions
  let categories

  try {
    const [fetchedWallet, fetchedCategories] = await Promise.all([
      getWalletById(userId, id),
      getCategories(userId),
    ])

    if (!fetchedWallet) {
      notFound()
    }
    wallet = fetchedWallet
    categories = fetchedCategories

    const [fetchedTransactions, fetchedHistory] = await Promise.all([
      getFilteredTransactions(userId, { walletIds: [id] }, { limit: 10 }),
      getSingleWalletBalanceDailyHistory(userId, id, 90),
    ])
    transactions = fetchedTransactions
    history = fetchedHistory
  } catch (error: unknown) {
    unstable_rethrow(error)
    notFound()
  }

  const isOwner = wallet.userId === userId

  return (
    <WalletDetails
      wallet={serializeData(wallet)}
      history={serializeData(history)}
      transactions={serializeData(transactions)}
      categories={serializeData(categories)}
      isOwner={isOwner}
    />
  )
}


export default function WalletDetailPage(props: React.ComponentProps<typeof WalletDetailPageContent>) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <WalletDetailPageContent {...props} />
    </Suspense>
  )
}
