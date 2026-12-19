import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { getCollection } from "@/lib/db/collections"
import { ObjectId, Filter } from "mongodb"
import { Budget, Transaction } from "@/types"
import { getCategories, fetchCategories } from "./categories"
import { getWallets, fetchWallets } from "./wallets"
import { getCurrencyConverter } from "@/lib/currency"
import { getPrivateFinancialScope, getScopeFilter } from "@/lib/scope"
import { expandTransactions } from "@/lib/calculations/split-utils"
import { serializeData } from "@/lib/utils"

export interface BudgetWithSpending extends Budget {
  spent: number
  categoryName: string
  categoryColor: string
  walletName?: string
}

function buildBudgetScopeFilter(userId: string, orgId?: string | null) {
  return orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
}

export async function fetchBudgets(userId: string, orgId?: string | null): Promise<Budget[]> {
  "use cache"
  cacheTag(`budgets-${userId}`)
  cacheLife("minutes")

  const budgetsColl = await getCollection<Budget>("budgets")
  const docs = await budgetsColl.find(buildBudgetScopeFilter(userId, orgId)).toArray()
  return serializeData(docs)
}

export const getBudgets = cache(async (userId: string): Promise<Budget[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchBudgets(userId, scope.organizationId)
})

export async function fetchActiveBudgets(userId: string, orgId?: string | null): Promise<Budget[]> {
  "use cache"
  cacheTag(`budgets-${userId}`)
  cacheLife("minutes")

  const budgetsColl = await getCollection<Budget>("budgets")
  const docs = await budgetsColl.find({ ...buildBudgetScopeFilter(userId, orgId), isActive: true }).toArray()
  return serializeData(docs)
}

export const getActiveBudgets = cache(async (userId: string): Promise<Budget[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchActiveBudgets(userId, scope.organizationId)
})

async function fetchBudgetById(
  userId: string,
  budgetId: string,
  orgId?: string | null
): Promise<Budget | null> {
  "use cache"
  cacheTag(`budgets-${userId}`)
  cacheLife("minutes")

  if (!ObjectId.isValid(budgetId)) return null
  const budgetsColl = await getCollection<Budget>("budgets")
  const doc = await budgetsColl.findOne({ _id: new ObjectId(budgetId), ...buildBudgetScopeFilter(userId, orgId) })
  return doc ? serializeData(doc) : null
}

export const getBudgetById = cache(async (userId: string, budgetId: string): Promise<Budget | null> => {
  try {
    const scope = await getPrivateFinancialScope()
    return await fetchBudgetById(userId, budgetId, scope.organizationId)
  } catch {
    return null
  }
})

export async function fetchBudgetsWithSpending(
  userId: string,
  orgId?: string | null
): Promise<BudgetWithSpending[]> {
  "use cache"
  cacheTag(`budgets-${userId}`, `transactions-${userId}`, `categories-${userId}`, `wallets-${userId}`)
  cacheLife("minutes")

  const filter = buildBudgetScopeFilter(userId, orgId)
  const budgets = await fetchBudgets(userId, orgId)
  const transactionsColl = await getCollection<Transaction>("transactions")
  const [categories, wallets] = await Promise.all([
    fetchCategories(userId, orgId),
    fetchWallets(userId, orgId),
  ])

  const categoryMap = new Map(categories.map((c) => [c._id.toString(), c]))
  const walletMap = new Map(wallets.map((w) => [w._id.toString(), w]))

  const budgetsWithSpending = await Promise.all(
    budgets.map(async (budget) => {
      const cat = categoryMap.get(budget.categoryId)
      const wallet = budget.walletId ? walletMap.get(budget.walletId) : undefined

      const query: Filter<Transaction> = {
        ...filter,
        $or: [
          { categoryId: budget.categoryId },
          { "splits.categoryId": budget.categoryId }
        ],
        type: { $in: ["expense", "transfer"] },
        date: budget.endDate
          ? { $gte: new Date(budget.startDate), $lte: new Date(budget.endDate) }
          : { $gte: new Date(budget.startDate) },
        ...(budget.walletId ? { walletId: budget.walletId } : {}),
      }

      const txs = await transactionsColl.find(query).toArray()
      const expandedTxs = expandTransactions(txs)
      const convert = await getCurrencyConverter(budget.currency, expandedTxs.map(tx => tx.currency))
      const spent = expandedTxs.reduce((sum, tx) => {
        if (
          (tx.type === "expense" || (tx.type === "transfer" && tx.transferType === "debit")) &&
          tx.categoryId === budget.categoryId
        ) {
          const convertedAmount = convert(tx.amount, tx.currency)
          return sum + convertedAmount
        }
        return sum
      }, 0)

      return {
        ...budget,
        spent,
        categoryName: cat ? cat.name : "Category",
        categoryColor: cat ? cat.color : "#94a3b8",
        walletName: wallet ? wallet.name : undefined,
      }
    })
  )

  return serializeData(budgetsWithSpending)
}

export const getBudgetsWithSpending = cache(async (userId: string): Promise<BudgetWithSpending[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchBudgetsWithSpending(userId, scope.organizationId)
})

// Builds the same category/wallet/date-range query used for spend calculation,
// shared by getBudgetWithSpendingById and getBudgetTransactions so both stay in sync.
function buildBudgetTransactionQuery(
  budget: Budget,
  scopeFilter: Filter<Transaction>
): Filter<Transaction> {
  const query: Filter<Transaction> = {
    ...scopeFilter,
    $or: [
      { categoryId: budget.categoryId },
      { "splits.categoryId": budget.categoryId }
    ],
    type: { $in: ["expense", "transfer"] },
    date: budget.endDate
      ? { $gte: budget.startDate, $lte: budget.endDate }
      : { $gte: budget.startDate },
    ...(budget.walletId ? { walletId: budget.walletId } : {}),
  }
  return query
}

export const getBudgetWithSpendingById = cache(
  async (userId: string, budgetId: string): Promise<BudgetWithSpending | null> => {
    const budget = await getBudgetById(userId, budgetId)
    if (!budget) return null

    const scope = await getPrivateFinancialScope()
    const filter = getScopeFilter(scope)
    const transactionsColl = await getCollection<Transaction>("transactions")
    const [categories, wallets] = await Promise.all([
      getCategories(userId),
      getWallets(userId),
    ])

    const cat = categories.find((c) => c._id.toString() === budget.categoryId)
    const wallet = budget.walletId ? wallets.find((w) => w._id.toString() === budget.walletId) : undefined

    const query = buildBudgetTransactionQuery(budget, filter)
    const txs = await transactionsColl.find(query).toArray()
    const expandedTxs = expandTransactions(txs)
    const convert = await getCurrencyConverter(budget.currency, expandedTxs.map((tx) => tx.currency))
    const spent = expandedTxs.reduce((sum, tx) => {
      if (
        (tx.type === "expense" || (tx.type === "transfer" && tx.transferType === "debit")) &&
        tx.categoryId === budget.categoryId
      ) {
        return sum + convert(tx.amount, tx.currency)
      }
      return sum
    }, 0)

    return {
      ...budget,
      spent,
      categoryName: cat ? cat.name : "Category",
      categoryColor: cat ? cat.color : "#94a3b8",
      walletName: wallet ? wallet.name : undefined,
    }
  }
)

// Returns the raw transaction list backing a budget's spend total, for display
// on the budget detail page (most recent first).
export const getBudgetTransactions = cache(
  async (userId: string, budgetId: string): Promise<Transaction[]> => {
    const budget = await getBudgetById(userId, budgetId)
    if (!budget) return []

    const scope = await getPrivateFinancialScope()
    const filter = getScopeFilter(scope)
    const transactionsColl = await getCollection<Transaction>("transactions")

    const query = buildBudgetTransactionQuery(budget, filter)
    return transactionsColl.find(query).sort({ date: -1 }).toArray()
  }
)