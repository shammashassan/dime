import type * as React from "react"
import RouteLoading from "./loading"
import { Suspense } from "react"
import type { Metadata } from "next"
import { requirePageAuth } from "@/lib/auth-guard"

export const metadata: Metadata = {
  title: "Transaction Details",
  description: "Detailed view of transaction info, category, and receipts.",
}
import { getTransactionById } from "@/lib/queries/transactions"
import { getCategoryById, getCategories } from "@/lib/queries/categories"
import { getWalletById } from "@/lib/queries/wallets"
import { notFound, unstable_rethrow } from "next/navigation"
import { TransactionDetails } from "@/components/transactions/transaction-details"
import { buttonVariants } from "@/components/ui/button"
import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import { Category } from "@/types"
import { cn, serializeData } from "@/lib/utils"

async function TransactionDetailPageContent({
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
    <div className="flex flex-col gap-6 max-w-2xl mx-auto w-full">
      <div>
        <Link
          href="/transactions"
          className={cn(
            buttonVariants({ variant: "ghost" }),
            "mb-2 pl-0 hover:bg-transparent text-muted-foreground hover:text-foreground flex items-center gap-1.5 text-xs font-bold"
          )}
        >
          <ArrowLeft data-icon="inline-start" className="size-3.5" /> Back to Transactions
        </Link>
        <h1 className="text-3xl font-extrabold tracking-tight text-foreground">Transaction Details</h1>
      </div>

      <div className="p-6 rounded-2xl border border-border/40 shadow-xs">
        <TransactionDetails
          transaction={serializeData(transaction)}
          category={serializeData(category)}
          wallet={serializeData(wallet)}
          linkedWallet={serializeData(linkedWallet)}
          categories={serializeData(categories)}
        />
      </div>
    </div>
  )
}


export default function TransactionDetailPage(props: React.ComponentProps<typeof TransactionDetailPageContent>) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <TransactionDetailPageContent {...props} />
    </Suspense>
  )
}
