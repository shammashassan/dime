import type * as React from "react"
import { Suspense } from "react"
import type { Metadata } from "next"
import type { Category } from "@/types"
import { requirePageAuth } from "@/lib/auth-guard"
import { getTransactionById } from "@/lib/queries/transactions"
import { getCategoryById, getCategories } from "@/lib/queries/categories"
import { getWalletById } from "@/lib/queries/wallets"
import { notFound, unstable_rethrow } from "next/navigation"
import { TransactionDetails } from "@/components/transactions/transaction-details"
import { TransactionDetailsModalShell } from "./transaction-details-modal"
import { serializeData } from "@/lib/utils"

export const metadata: Metadata = {
  title: "Transaction Details",
  description: "Detailed view of transaction info, category, and receipts.",
}

export const instant = false

async function InterceptedTransactionPageContent({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await requirePageAuth()
  const userId = session.user.id

  let id: string
  try {
    const resolvedParams = await params
    id = resolvedParams.id
  } catch (_err) {
    notFound()
  }

  let transaction
  let category = null
  let wallet = null
  let linkedWallet = null

  let categories: Category[] = []

  try {
    transaction = await getTransactionById(userId, id)
    if (!transaction) {
      notFound()
    }

    const [cat, w, allCats] = await Promise.all([
      getCategoryById(userId, transaction.categoryId || ""),
      getWalletById(userId, transaction.walletId),
      getCategories(userId),
    ])
    category = cat
    wallet = w
    categories = allCats

    if (transaction.type === "transfer" && transaction.linkedTransactionId) {
      const linkedTx = await getTransactionById(userId, transaction.linkedTransactionId)
      if (linkedTx) {
        linkedWallet = await getWalletById(userId, linkedTx.walletId)
      }
    }
  } catch (err: unknown) {
    unstable_rethrow(err)
    notFound()
  }

  return (
    <TransactionDetailsModalShell>
      <TransactionDetails
        transaction={serializeData(transaction)}
        category={serializeData(category)}
        wallet={serializeData(wallet)}
        linkedWallet={serializeData(linkedWallet)}
        categories={serializeData(categories)}
      />
    </TransactionDetailsModalShell>
  )
}


export default function InterceptedTransactionPage(props: React.ComponentProps<typeof InterceptedTransactionPageContent>) {
  return (
    <Suspense fallback={null}>
      <InterceptedTransactionPageContent {...props} />
    </Suspense>
  )
}
