import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { getCollection } from "@/lib/db/collections"
import { ObjectId, Filter } from "mongodb"
import { Transaction, InvestmentTransaction, Wallet } from "@/types"
import { getPrivateFinancialScope } from "@/lib/scope"
import { serializeData } from "@/lib/utils"
import { parseSearchQuery } from "./search-parser"

export interface TransactionFilters {
  startDate?: Date
  endDate?: Date
  type?: "income" | "expense" | "transfer"
  categoryIds?: string[]
  walletIds?: string[]
  minAmount?: number
  maxAmount?: number
  tags?: string[]
  search?: string
  isFlagged?: boolean
  needsReview?: boolean
  recurringId?: string
}

function buildQuery(
  filters: TransactionFilters,
  allowedWalletIds: string[],
  scopeFilter: Filter<Transaction>
): Filter<Transaction> {
  // Query transactions in wallets the user has access to
  const query: Filter<Transaction> = {
    ...scopeFilter,
    walletId: { $in: allowedWalletIds }
  }

  const andConditions: Filter<Transaction>[] = []

  if (filters.startDate || filters.endDate) {
    const dateQuery: { $gte?: Date; $lte?: Date } = {}
    if (filters.startDate) {
      dateQuery.$gte = filters.startDate
    }
    if (filters.endDate) {
      dateQuery.$lte = filters.endDate
    }
    query.date = dateQuery
  }

  if (filters.type) {
    query.type = filters.type
  }

  if (filters.categoryIds && filters.categoryIds.length > 0) {
    const hasUncategorized = filters.categoryIds.includes("uncategorized")
    const specificCategoryIds = filters.categoryIds.filter(id => id !== "uncategorized")

    const categoryOrConditions: Filter<Transaction>[] = []
    if (specificCategoryIds.length > 0) {
      categoryOrConditions.push(
        { categoryId: { $in: specificCategoryIds } },
        { "splits.categoryId": { $in: specificCategoryIds } }
      )
    }
    if (hasUncategorized) {
      categoryOrConditions.push({
        $and: [
          { categoryId: { $in: [null, ""] } },
          {
            $or: [
              { splits: { $exists: false } },
              { splits: { $size: 0 } },
            ],
          },
        ],
      })
    }

    if (categoryOrConditions.length > 0) {
      andConditions.push({ $or: categoryOrConditions })
    }
  }

  if (filters.walletIds && filters.walletIds.length > 0) {
    // Intersect requested wallets with allowed wallets for security
    const intersected = filters.walletIds.filter(id => allowedWalletIds.includes(id))
    query.walletId = { $in: intersected }
  }

  if (filters.minAmount !== undefined || filters.maxAmount !== undefined) {
    const amountQuery: { $gte?: number; $lte?: number } = {}
    if (filters.minAmount !== undefined) {
      amountQuery.$gte = filters.minAmount
    }
    if (filters.maxAmount !== undefined) {
      amountQuery.$lte = filters.maxAmount
    }
    query.amount = amountQuery
  }

  if (filters.tags && filters.tags.length > 0) {
    query.tags = { $in: filters.tags }
  }

  if (filters.search) {
    const parsed = parseSearchQuery(filters.search)
    const { textQuery, operators } = parsed

    if (operators.type && !filters.type) {
      query.type = operators.type
    }
    if (operators.startDate && !filters.startDate) {
      query.date = { ...(query.date as object), $gte: operators.startDate }
    }
    if (operators.endDate && !filters.endDate) {
      query.date = { ...(query.date as object), $lte: operators.endDate }
    }
    if (operators.exactAmount !== undefined) {
      query.amount = operators.exactAmount
    } else {
      if (operators.minAmount !== undefined && filters.minAmount === undefined) {
        query.amount = { ...(query.amount as object), $gte: operators.minAmount }
      }
      if (operators.maxAmount !== undefined && filters.maxAmount === undefined) {
        query.amount = { ...(query.amount as object), $lte: operators.maxAmount }
      }
    }
    if (operators.isSplit) {
      query.isSplit = true
    }
    if (operators.status === "flagged" && filters.isFlagged === undefined) {
      query.isFlagged = true
    }
    if (operators.status === "review" && filters.needsReview === undefined) {
      query.needsReview = true
    }
    if (operators.tag) {
      query.tags = { $in: [new RegExp(operators.tag, "i")] }
    }
    if (operators.merchant) {
      query.description = { $regex: operators.merchant, $options: "i" }
    }

    if (textQuery) {
      andConditions.push({
        $or: [
          { description: { $regex: textQuery, $options: "i" } },
          { notes: { $regex: textQuery, $options: "i" } },
        ],
      })
    }
  }

  if (filters.isFlagged !== undefined) {
    query.isFlagged = filters.isFlagged
  }

  if (filters.needsReview !== undefined) {
    query.needsReview = filters.needsReview
  }

  if (filters.recurringId) {
    query.recurringId = filters.recurringId
    query.isRecurring = true
  }

  if (andConditions.length > 0) {
    if (scopeFilter.$or) {
      query.$and = [
        { $or: scopeFilter.$or },
        ...andConditions
      ]
      delete query.$or
    } else {
      query.$and = andConditions
    }
  }

  return query
}

type SerializableTransactionFilters = Omit<TransactionFilters, "startDate" | "endDate"> & {
  startDateIso?: string
  endDateIso?: string
}

function toSerializableFilters(filters: TransactionFilters): SerializableTransactionFilters {
  const { startDate, endDate, ...rest } = filters
  return {
    ...rest,
    startDateIso: startDate ? startDate.toISOString() : undefined,
    endDateIso: endDate ? endDate.toISOString() : undefined,
  }
}

function fromSerializableFilters(filters: SerializableTransactionFilters): TransactionFilters {
  const { startDateIso, endDateIso, ...rest } = filters
  return {
    ...rest,
    startDate: startDateIso ? new Date(startDateIso) : undefined,
    endDate: endDateIso ? new Date(endDateIso) : undefined,
  }
}

function buildWalletScopeFilter(userId: string, orgId: string | null | undefined): Filter<Wallet> {
  return orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
}

async function runFilteredTransactionsQuery(
  userId: string,
  orgId: string | null | undefined,
  filters: TransactionFilters,
  pagination?: { limit?: number; skip?: number },
  sort?: { sortBy?: "date" | "amount" | "description"; sortOrder?: "asc" | "desc" }
): Promise<Transaction[]> {
  const scopeFilter: Filter<Transaction> = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
  const [transactionsColl, walletsColl] = await Promise.all([
    getCollection<Transaction>("transactions"),
    getCollection<Wallet>("wallets"),
  ])

  const wallets = await walletsColl
    .find({ ...buildWalletScopeFilter(userId, orgId), isArchived: false })
    .project<{ _id: ObjectId }>({ _id: 1 })
    .toArray()
  const allowedWalletIds = wallets.map((w) => w._id.toString())

  const query = buildQuery(filters, allowedWalletIds, scopeFilter)

  const sortBy = sort?.sortBy || "date"
  const sortOrder = sort?.sortOrder === "asc" ? 1 : -1
  const sortObj: Record<string, 1 | -1> = {}
  sortObj[sortBy] = sortOrder
  if (sortBy !== "date") sortObj.date = -1
  sortObj.createdAt = -1

  let cursor = transactionsColl.find(query).sort(sortObj)

  if (pagination) {
    if (pagination.skip !== undefined) {
      cursor = cursor.skip(pagination.skip)
    }
    if (pagination.limit !== undefined) {
      cursor = cursor.limit(pagination.limit)
    }
  }

  return serializeData(await cursor.toArray())
}

async function fetchFilteredTransactionsCached(
  userId: string,
  orgId: string | null | undefined,
  filters: SerializableTransactionFilters,
  pagination?: { limit?: number; skip?: number },
  sort?: { sortBy?: "date" | "amount" | "description"; sortOrder?: "asc" | "desc" }
): Promise<Transaction[]> {
  "use cache"
  cacheTag(`transactions-${userId}`, `wallets-${userId}`, `dashboard-${userId}`)
  cacheLife("minutes")

  return runFilteredTransactionsQuery(userId, orgId, fromSerializableFilters(filters), pagination, sort)
}

export const getFilteredTransactions = cache(
  async (
    userId: string,
    filters: TransactionFilters,
    pagination?: { limit?: number; skip?: number },
    sort?: { sortBy?: "date" | "amount" | "description"; sortOrder?: "asc" | "desc" }
  ): Promise<Transaction[]> => {
    const scope = await getPrivateFinancialScope()
    // Decouple free-text search from "use cache" to prevent cache memory bloat
    if (filters.search) {
      return runFilteredTransactionsQuery(userId, scope.organizationId, filters, pagination, sort)
    }
    return fetchFilteredTransactionsCached(
      userId,
      scope.organizationId,
      toSerializableFilters(filters),
      pagination,
      sort
    )
  }
)

async function runFilteredTransactionsCountQuery(
  userId: string,
  orgId: string | null | undefined,
  filters: TransactionFilters
): Promise<number> {
  const scopeFilter: Filter<Transaction> = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
  const [transactionsColl, walletsColl] = await Promise.all([
    getCollection<Transaction>("transactions"),
    getCollection<Wallet>("wallets"),
  ])

  const wallets = await walletsColl
    .find({ ...buildWalletScopeFilter(userId, orgId), isArchived: false })
    .project<{ _id: ObjectId }>({ _id: 1 })
    .toArray()
  const allowedWalletIds = wallets.map((w) => w._id.toString())

  const query = buildQuery(filters, allowedWalletIds, scopeFilter)
  return transactionsColl.countDocuments(query)
}

async function fetchFilteredTransactionsCountCached(
  userId: string,
  orgId: string | null | undefined,
  filters: SerializableTransactionFilters
): Promise<number> {
  "use cache"
  cacheTag(`transactions-${userId}`, `wallets-${userId}`, `dashboard-${userId}`)
  cacheLife("minutes")

  return runFilteredTransactionsCountQuery(userId, orgId, fromSerializableFilters(filters))
}

export const getFilteredTransactionsCount = cache(
  async (userId: string, filters: TransactionFilters): Promise<number> => {
    const scope = await getPrivateFinancialScope()
    // Decouple free-text search from "use cache" to prevent cache memory bloat
    if (filters.search) {
      return runFilteredTransactionsCountQuery(userId, scope.organizationId, filters)
    }
    return fetchFilteredTransactionsCountCached(
      userId,
      scope.organizationId,
      toSerializableFilters(filters)
    )
  }
)

async function fetchTransactionByIdCached(
  userId: string,
  transactionId: string,
  orgId: string | null | undefined
): Promise<Transaction | null> {
  "use cache"
  cacheTag(`transactions-${userId}`, `wallets-${userId}`)
  cacheLife("minutes")

  try {
    const scopeFilter: Filter<Transaction> = orgId
      ? { organizationId: orgId }
      : {
          userId,
          $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
        }
    const [transactionsColl, walletsColl] = await Promise.all([
      getCollection<Transaction>("transactions"),
      getCollection<Wallet>("wallets"),
    ])
    const wallets = await walletsColl
      .find({ ...buildWalletScopeFilter(userId, orgId), isArchived: false })
      .project<{ _id: ObjectId }>({ _id: 1 })
      .toArray()
    const allowedWalletIds = wallets.map((w) => w._id.toString())

    const doc = await transactionsColl.findOne({
      _id: new ObjectId(transactionId),
      walletId: { $in: allowedWalletIds },
      ...scopeFilter,
    })
    return doc ? serializeData(doc) : null
  } catch {
    return null
  }
}

export const getTransactionById = cache(
  async (userId: string, transactionId: string): Promise<Transaction | null> => {
    const scope = await getPrivateFinancialScope()
    return fetchTransactionByIdCached(userId, transactionId, scope.organizationId)
  }
)

async function fetchRecentTransactions(
  userId: string,
  limit: number,
  orgId?: string | null
): Promise<Transaction[]> {
  "use cache"
  cacheTag(
    `transactions-${userId}`,
    `wallets-${userId}`,
    `investments-${userId}`,
    `dashboard-${userId}`
  )
  cacheLife("minutes")

  const scopeFilter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }

  const [transactionsColl, invColl, walletsColl] = await Promise.all([
    getCollection<Transaction>("transactions"),
    getCollection<InvestmentTransaction>("investment_transactions"),
    getCollection<Wallet>("wallets"),
  ])

  const allWallets = await walletsColl.find(scopeFilter).toArray()
  const walletCurrencyMap = new Map(allWallets.map((w) => [w._id.toString(), w.currency]))

  const [regularTxs, invTxs] = await Promise.all([
    transactionsColl.find(scopeFilter).sort({ date: -1, createdAt: -1 }).limit(limit).toArray(),
    invColl.find(scopeFilter).sort({ date: -1, createdAt: -1 }).limit(limit).toArray(),
  ])

  const mappedInvTxs: Transaction[] = invTxs.map((it) => {
    const isPositive =
      it.type === "sell" || it.type === "cash_dividend" || it.type === "interest"
    const amount = Math.abs(it.cashImpact !== 0 ? it.cashImpact : it.grossAmount || 0)
    const currency = walletCurrencyMap.get(it.walletId) || "USD"

    let description = `${it.type.toUpperCase()} ${it.symbol}`
    if (it.type === "cash_dividend") {
      description = `Dividend: ${it.symbol}`
    } else if (it.quantity > 0 && it.price > 0) {
      description = `${it.type.toUpperCase()} ${it.symbol} (${it.quantity} @ ${(it.price / 100).toFixed(2)})`
    }

    return {
      _id: it._id,
      userId: it.userId,
      walletId: it.walletId,
      categoryId: null,
      type: isPositive ? "income" : "expense",
      amount,
      currency,
      description,
      notes: it.notes || `Investment · ${it.assetType?.toUpperCase() || "ASSET"}`,
      date: it.date,
      tags: ["investment", it.type, it.symbol].filter(Boolean),
      isRecurring: false,
      isInvestment: true,
      investmentType: it.type,
      symbol: it.symbol,
      createdAt: it.createdAt,
      updatedAt: it.updatedAt,
    }
  })

  const combined = [...regularTxs, ...mappedInvTxs]
  combined.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  return serializeData(combined.slice(0, limit))
}

export const getRecentTransactions = cache(
  async (userId: string, limit: number = 6): Promise<Transaction[]> => {
    const scope = await getPrivateFinancialScope()
    return fetchRecentTransactions(userId, limit, scope.organizationId)
  }
)
