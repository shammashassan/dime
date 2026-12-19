import type * as React from "react"
import RouteLoading from "./loading"
import { Suspense } from "react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Budget Details",
  description: "Track detailed budget performance, historical spending, and related transactions.",
}
import { notFound } from "next/navigation"
import { requirePageAuth } from "@/lib/auth-guard"
import { getBudgetWithSpendingById, getBudgetTransactions } from "@/lib/queries/budgets"
import { getCategories } from "@/lib/queries/categories"
import { getWallets } from "@/lib/queries/wallets"
import { Category } from "@/types"
import { BudgetDetails } from "@/components/budgets/budget-details"
import { serializeData } from "@/lib/utils"


interface PageProps {
  params: Promise<{ id: string }>
}

async function BudgetDetailPageContent({ params }: PageProps) {
  const { id } = await params
  const session = await requirePageAuth()
  const userId = session.user.id

  const [budget, transactions, categories, wallets] = await Promise.all([
    getBudgetWithSpendingById(userId, id),
    getBudgetTransactions(userId, id),
    getCategories(userId),
    getWallets(userId),
  ])

  if (!budget) {
    notFound()
  }

  // Filter categories to only expense to represent budgets (consistent with the budgets list page)
  const expenseCategories = categories.filter((c: Category) => {
    if (Array.isArray(c.type)) {
      return c.type.includes("expense")
    }
    return c.type === "expense" || c.type === "both"
  })

  return (
    <BudgetDetails
      budget={serializeData(budget)}
      transactions={serializeData(transactions)}
      categories={serializeData(expenseCategories)}
      wallets={serializeData(wallets)}
    />
  )
}


export default function BudgetDetailPage(props: React.ComponentProps<typeof BudgetDetailPageContent>) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <BudgetDetailPageContent {...props} />
    </Suspense>
  )
}
