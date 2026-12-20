import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { getCollection } from "@/lib/db/collections"
import {
  InvestmentTransaction,
  InvestmentPrice,
  InvestmentHolding,
  Wallet,
  Watchlist,
  WatchlistItem,
  PriceHistoryPoint,
  PortfolioRisk,
  SectorAllocation,
} from "@/types"
import { ObjectId, Filter } from "mongodb"
import { getPrivateFinancialScope } from "@/lib/scope"
import { serializeData } from "@/lib/utils"
import {
  deriveHoldingState,
  calculatePortfolioRisk,
  calculateSectorAllocation,
} from "@/lib/calculations/investments"

function buildInvScopeFilter(userId: string, orgId?: string | null) {
  return orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
}

async function fetchTransactionsByAccount(
  userId: string,
  accountId: string,
  orgId?: string | null
): Promise<InvestmentTransaction[]> {
  "use cache"
  cacheTag(`investments-${userId}`)
  cacheLife("minutes")

  const transactionsColl = await getCollection<InvestmentTransaction>("investment_transactions")
  const docs = await transactionsColl
    .find({ walletId: accountId, ...buildInvScopeFilter(userId, orgId) })
    .sort({ date: -1 })
    .toArray()
  return serializeData(docs)
}

export const getTransactionsByAccount = cache(async (accountId: string) => {
  const scope = await getPrivateFinancialScope()
  return fetchTransactionsByAccount(scope.userId, accountId, scope.organizationId)
})

async function fetchTransactionsByHolding(
  userId: string,
  holdingId: string,
  orgId?: string | null
): Promise<InvestmentTransaction[]> {
  "use cache"
  cacheTag(`investments-${userId}`)
  cacheLife("minutes")

  const transactionsColl = await getCollection<InvestmentTransaction>("investment_transactions")
  const docs = await transactionsColl
    .find({ holdingId, ...buildInvScopeFilter(userId, orgId) })
    .sort({ date: -1 })
    .toArray()
  return serializeData(docs)
}

export const getTransactionsByHolding = cache(async (holdingId: string) => {
  const scope = await getPrivateFinancialScope()
  return fetchTransactionsByHolding(scope.userId, holdingId, scope.organizationId)
})

async function fetchLatestPricesRecord(holdingIds: string[]): Promise<Record<string, number>> {
  "use cache"
  cacheTag("investment-prices")
  cacheLife("minutes")

  if (holdingIds.length === 0) return {}

  const pricesColl = await getCollection<InvestmentPrice>("investment_prices")
  const pipeline = [
    { $match: { holdingId: { $in: holdingIds } } },
    { $sort: { date: -1, createdAt: -1 } },
    {
      $group: {
        _id: "$holdingId",
        latestPrice: { $first: "$price" },
      },
    },
  ]

  const results = await pricesColl.aggregate(pipeline).toArray()
  const record: Record<string, number> = {}
  for (const row of results) {
    record[String(row._id)] = Number(row.latestPrice)
  }
  return record
}

export const getLatestPrices = cache(async (holdingIds: string[]) => {
  const sortedIds = [...holdingIds].sort()
  const record = await fetchLatestPricesRecord(sortedIds)
  return new Map<string, number>(Object.entries(record))
})

export async function fetchPortfolioHoldings(
  userId: string,
  orgId?: string | null
): Promise<InvestmentHolding[]> {
  "use cache"
  cacheTag(`investments-${userId}`, `wallets-${userId}`, `net-worth-${userId}`)
  cacheLife("minutes")

  const scopeFilter = buildInvScopeFilter(userId, orgId)
  const transactionsColl = await getCollection<InvestmentTransaction>("investment_transactions")

  const allTransactions = await transactionsColl.find(scopeFilter).toArray()
  if (allTransactions.length === 0) {
    return []
  }

  const holdingIds = Array.from(new Set(allTransactions.map((t) => t.holdingId)))
  const [latestPrices, walletsColl] = await Promise.all([
    getLatestPrices(holdingIds),
    getCollection<Wallet>("wallets"),
  ])

  const wallets = await walletsColl
    .find(scopeFilter)
    .project<Pick<Wallet, "_id" | "currency">>({ _id: 1, currency: 1 })
    .toArray()

  const walletCurrencyMap = new Map<string, string>()
  for (const w of wallets) {
    if (w.currency) {
      walletCurrencyMap.set(w._id.toString(), w.currency)
    }
  }

  return serializeData(deriveHoldingState(allTransactions, latestPrices, walletCurrencyMap))
}

export const getPortfolioHoldings = cache(async (): Promise<InvestmentHolding[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchPortfolioHoldings(scope.userId, scope.organizationId)
})

async function fetchAllInvestmentTransactions(
  userId: string,
  orgId?: string | null
): Promise<InvestmentTransaction[]> {
  "use cache"
  cacheTag(`investments-${userId}`, `wallets-${userId}`)
  cacheLife("minutes")

  const transactionsColl = await getCollection<InvestmentTransaction>("investment_transactions")
  const txs = await transactionsColl
    .find(buildInvScopeFilter(userId, orgId))
    .sort({ date: -1, createdAt: -1 })
    .toArray()

  if (txs.length === 0) {
    return []
  }

  const walletsColl = await getCollection<Wallet>("wallets")
  const walletIds = Array.from(new Set(txs.map((t) => t.walletId))).filter(Boolean)
  const objectIds = walletIds
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id))

  const wallets = objectIds.length > 0
    ? await walletsColl
        .find({ _id: { $in: objectIds } })
        .project<Pick<Wallet, "_id" | "currency">>({ _id: 1, currency: 1 })
        .toArray()
    : []

  const walletCurrencyMap = new Map<string, string>()
  for (const w of wallets) {
    if (w.currency) {
      walletCurrencyMap.set(w._id.toString(), w.currency)
    }
  }

  return serializeData(
    txs.map((t) => ({
      ...t,
      currency: t.currency || walletCurrencyMap.get(t.walletId) || "USD",
    }))
  )
}

export const getAllInvestmentTransactions = cache(async (): Promise<InvestmentTransaction[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchAllInvestmentTransactions(scope.userId, scope.organizationId)
})

async function fetchRecentInvestmentTransactions(
  userId: string,
  limit: number,
  orgId?: string | null
): Promise<InvestmentTransaction[]> {
  "use cache"
  cacheTag(`investments-${userId}`, `wallets-${userId}`)
  cacheLife("minutes")

  const transactionsColl = await getCollection<InvestmentTransaction>("investment_transactions")
  const txs = await transactionsColl
    .find(buildInvScopeFilter(userId, orgId))
    .sort({ date: -1, createdAt: -1 })
    .limit(limit)
    .toArray()

  if (txs.length === 0) {
    return []
  }

  const walletsColl = await getCollection<Wallet>("wallets")
  const walletIds = Array.from(new Set(txs.map((t) => t.walletId))).filter(Boolean)
  const objectIds = walletIds
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id))

  const wallets = objectIds.length > 0
    ? await walletsColl
        .find({ _id: { $in: objectIds } })
        .project<Pick<Wallet, "_id" | "currency">>({ _id: 1, currency: 1 })
        .toArray()
    : []

  const walletCurrencyMap = new Map<string, string>()
  for (const w of wallets) {
    if (w.currency) {
      walletCurrencyMap.set(w._id.toString(), w.currency)
    }
  }

  return serializeData(
    txs.map((t) => ({
      ...t,
      currency: t.currency || walletCurrencyMap.get(t.walletId) || "USD",
    }))
  )
}

export const getRecentInvestmentTransactions = cache(async (limit: number = 10): Promise<InvestmentTransaction[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchRecentInvestmentTransactions(scope.userId, limit, scope.organizationId)
})

async function fetchPriceHistory(
  holdingId: string,
  days: number
): Promise<PriceHistoryPoint[]> {
  "use cache"
  cacheTag(`investment-prices-${holdingId}`)
  cacheLife("minutes")

  const pricesColl = await getCollection<InvestmentPrice>("investment_prices")
  const cutoffDate = new Date(Date.now() - days * 24 * 3600 * 1000)

  const prices = await pricesColl
    .find({
      holdingId,
      date: { $gte: cutoffDate },
    })
    .sort({ date: 1 })
    .toArray()

  return prices.map((p) => ({
    date: p.date instanceof Date ? p.date.toISOString().slice(0, 10) : String(p.date).slice(0, 10),
    price: p.price,
    source: p.source || "manual",
  }))
}

export const getPriceHistory = cache(
  async (holdingId: string, days: number = 365): Promise<PriceHistoryPoint[]> => {
    return fetchPriceHistory(holdingId, days)
  }
)

async function fetchDividendTransactions(
  userId: string,
  orgId: string | null | undefined,
  accountId?: string
): Promise<InvestmentTransaction[]> {
  "use cache"
  cacheTag(`investments-${userId}`)
  cacheLife("minutes")

  const transactionsColl = await getCollection<InvestmentTransaction>("investment_transactions")
  const query: Filter<InvestmentTransaction> = {
    ...buildInvScopeFilter(userId, orgId),
    type: { $in: ["cash_dividend", "reinvested_dividend"] },
    ...(accountId ? { walletId: accountId } : {}),
  }

  const docs = await transactionsColl.find(query).sort({ date: -1 }).toArray()
  return serializeData(docs)
}

export const getDividendTransactions = cache(
  async (userId: string, accountId?: string): Promise<InvestmentTransaction[]> => {
    const scope = await getPrivateFinancialScope()
    return fetchDividendTransactions(userId, scope.organizationId, accountId)
  }
)

async function fetchWatchlists(
  userId: string,
  orgId?: string | null
): Promise<Array<Watchlist & { items: WatchlistItem[] }>> {
  "use cache"
  cacheTag(`watchlists-${userId}`)
  cacheLife("minutes")

  const watchlistsColl = await getCollection<Watchlist>("watchlists")
  const itemsColl = await getCollection<WatchlistItem>("watchlist_items")

  const watchlists = await watchlistsColl
    .find(buildInvScopeFilter(userId, orgId))
    .sort({ createdAt: -1 })
    .toArray()

  if (watchlists.length === 0) return []

  const watchlistIds = watchlists.map((w) => w._id.toString())
  const allItems = await itemsColl
    .find({ watchlistId: { $in: watchlistIds } })
    .sort({ createdAt: 1 })
    .toArray()

  const itemsByWatchlist = new Map<string, WatchlistItem[]>()
  for (const item of allItems) {
    const list = itemsByWatchlist.get(item.watchlistId) || []
    list.push(item)
    itemsByWatchlist.set(item.watchlistId, list)
  }

  return serializeData(
    watchlists.map((w) => ({
      ...w,
      items: itemsByWatchlist.get(w._id.toString()) || [],
    }))
  )
}

export const getWatchlists = cache(
  async (userId: string): Promise<Array<Watchlist & { items: WatchlistItem[] }>> => {
    const scope = await getPrivateFinancialScope()
    return fetchWatchlists(userId, scope.organizationId)
  }
)

export function getPortfolioRiskAndAllocation(holdings: InvestmentHolding[]): {
  risk: PortfolioRisk
  allocation: SectorAllocation[]
} {
  return {
    risk: calculatePortfolioRisk(holdings),
    allocation: calculateSectorAllocation(holdings),
  }
}

