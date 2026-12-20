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
import { Skeleton } from "@/components/ui/skeleton"
import { TransactionDetailsModalShell } from "./transaction-details-modal"
import { serializeData } from "@/lib/utils"

export const metadata: Metadata = {
  title: "Transaction Details",
  description: "Detailed view of transaction info, category, and receipts.",
}

export const instant = false

function TransactionDetailsSkeleton() {
  return (
    <div className="pt-2 min-w-0 flex flex-col gap-6">
      <div className="flex items-center justify-between pb-6 border-b border-border/20">
        <div className="flex items-center gap-3.5">
          <Skeleton className="size-12 rounded-xl shrink-0" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-6 w-36 rounded-md" />
            <Skeleton className="h-4 w-24 rounded-md" />
          </div>
        </div>
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>

      <div className="flex flex-col gap-3">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="flex justify-between items-center py-1.5">
            <Skeleton className="h-4 w-24 rounded-md" />
            <Skeleton className="h-4 w-32 rounded-md" />
          </div>
        ))}
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t border-border/20">
        <Skeleton className="h-9 w-20 rounded-xl" />
        <Skeleton className="h-9 w-20 rounded-xl" />
      </div>
    </div>
  )
}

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
    <TransactionDetails
      transaction={serializeData(transaction)}
      category={serializeData(category)}
      wallet={serializeData(wallet)}
      linkedWallet={serializeData(linkedWallet)}
      categories={serializeData(categories)}
    />
  )
}


export default function InterceptedTransactionPage(props: React.ComponentProps<typeof InterceptedTransactionPageContent>) {
  return (
    <TransactionDetailsModalShell>
      <Suspense fallback={<TransactionDetailsSkeleton />}>
        <InterceptedTransactionPageContent {...props} />
      </Suspense>
    </TransactionDetailsModalShell>
  )
}
