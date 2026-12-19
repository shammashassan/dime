import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { getCollection } from "@/lib/db/collections"
import { ObjectId, Filter } from "mongodb"
import { Budget, Transaction } from "@/types"
import { fetchCategories } from "./categories"
import { fetchWallets } from "./wallets"
import { getCurrencyConverter } from "@/lib/currency"
import { getPrivateFinancialScope, buildScopedQuery } from "@/lib/scope"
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

      const query = buildScopedQuery(filter as Record<string, unknown>, {
        $or: [
          { categoryId: budget.categoryId },
          { "splits.categoryId": budget.categoryId },
        ],
        type: { $in: ["expense", "transfer"] },
        date: budget.endDate
          ? { $gte: new Date(budget.startDate), $lte: new Date(budget.endDate) }
          : { $gte: new Date(budget.startDate) },
        ...(budget.walletId ? { walletId: budget.walletId } : {}),
      }) as Filter<Transaction>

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
  return buildScopedQuery(scopeFilter as Record<string, unknown>, {
    $or: [
      { categoryId: budget.categoryId },
      { "splits.categoryId": budget.categoryId },
    ],
    type: { $in: ["expense", "transfer"] },
    date: budget.endDate
      ? { $gte: new Date(budget.startDate), $lte: new Date(budget.endDate) }
      : { $gte: new Date(budget.startDate) },
    ...(budget.walletId ? { walletId: budget.walletId } : {}),
  }) as Filter<Transaction>
}

async function fetchBudgetWithSpendingById(
  userId: string,
  budgetId: string,
  orgId?: string | null
): Promise<BudgetWithSpending | null> {
  "use cache"
  cacheTag(`budgets-${userId}`, `transactions-${userId}`, `categories-${userId}`, `wallets-${userId}`)
  cacheLife("minutes")

  const budget = await fetchBudgetById(userId, budgetId, orgId)
  if (!budget) return null

  const filter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
  const transactionsColl = await getCollection<Transaction>("transactions")
  const [categories, wallets] = await Promise.all([
    fetchCategories(userId, orgId),
    fetchWallets(userId, orgId),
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

  return serializeData({
    ...budget,
    spent,
    categoryName: cat ? cat.name : "Category",
    categoryColor: cat ? cat.color : "#94a3b8",
    walletName: wallet ? wallet.name : undefined,
  })
}

export const getBudgetWithSpendingById = cache(
  async (userId: string, budgetId: string): Promise<BudgetWithSpending | null> => {
    const scope = await getPrivateFinancialScope()
    return fetchBudgetWithSpendingById(userId, budgetId, scope.organizationId)
  }
)

async function fetchBudgetTransactions(
  userId: string,
  budgetId: string,
  orgId?: string | null
): Promise<Transaction[]> {
  "use cache"
  cacheTag(`budgets-${userId}`, `transactions-${userId}`)
  cacheLife("minutes")

  const budget = await fetchBudgetById(userId, budgetId, orgId)
  if (!budget) return []

  const filter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
  const transactionsColl = await getCollection<Transaction>("transactions")

  const query = buildBudgetTransactionQuery(budget, filter)
  return serializeData(await transactionsColl.find(query).sort({ date: -1 }).toArray())
}

// Returns the raw transaction list backing a budget's spend total, for display
// on the budget detail page (most recent first).
export const getBudgetTransactions = cache(
  async (userId: string, budgetId: string): Promise<Transaction[]> => {
    const scope = await getPrivateFinancialScope()
    return fetchBudgetTransactions(userId, budgetId, scope.organizationId)
  }
)