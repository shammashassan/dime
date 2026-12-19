import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { getCollection } from "@/lib/db/collections"
import { ObjectId } from "mongodb"
import { Wallet, Transaction } from "@/types"
import { getPrivateFinancialScope } from "@/lib/scope"
import { serializeData } from "@/lib/utils"
import { endOfMonth, subMonths, startOfMonth, format, endOfDay, subDays, startOfDay } from "date-fns"

export async function fetchWallets(userId: string, orgId?: string | null): Promise<Wallet[]> {
  "use cache"
  cacheTag(`wallets-${userId}`)
  cacheLife("minutes")

  const filter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
  const walletsColl = await getCollection<Wallet>("wallets")

  const docs = await walletsColl
    .find({
      ...filter,
      isArchived: false,
    })
    .sort({ name: 1 })
    .toArray()

  return serializeData(docs)
}

export const getWallets = cache(async (userId: string): Promise<Wallet[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchWallets(userId, scope.organizationId)
})

export async function fetchAllWalletsIncludingArchived(userId: string, orgId?: string | null): Promise<Wallet[]> {
  "use cache"
  cacheTag(`wallets-${userId}`)
  cacheLife("minutes")

  const filter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
  const walletsColl = await getCollection<Wallet>("wallets")

  const docs = await walletsColl.find(filter).sort({ isArchived: 1, name: 1 }).toArray()
  return serializeData(docs)
}

export const getAllWalletsIncludingArchived = cache(async (userId: string): Promise<Wallet[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchAllWalletsIncludingArchived(userId, scope.organizationId)
})

async function fetchWalletById(userId: string, walletId: string, orgId?: string | null): Promise<Wallet | null> {
  "use cache"
  cacheTag(`wallets-${userId}`)
  cacheLife("minutes")

  try {
    const filter = orgId
      ? { organizationId: orgId }
      : {
          userId,
          $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
        }
    const walletsColl = await getCollection<Wallet>("wallets")

    const doc = await walletsColl.findOne({
      _id: new ObjectId(walletId),
      ...filter,
    })
    return doc ? serializeData(doc) : null
  } catch {
    return null
  }
}

export const getWalletById = cache(async (userId: string, walletId: string): Promise<Wallet | null> => {
  const scope = await getPrivateFinancialScope()
  return fetchWalletById(userId, walletId, scope.organizationId)
})

async function fetchSingleWalletBalanceHistory(
  userId: string,
  walletId: string,
  monthsCount: number,
  orgId?: string | null
) {
  "use cache"
  cacheTag(`wallets-${userId}`, `transactions-${userId}`)
  cacheLife("minutes")

  const filter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
  const walletsColl = await getCollection<Wallet>("wallets")
  const wallet = await walletsColl.findOne({ _id: new ObjectId(walletId), ...filter })
  if (!wallet) return []

  const transactionsColl = await getCollection<Transaction>("transactions")
  // Generate month end dates
  const months: Date[] = []
  for (let i = 0; i < monthsCount; i++) {
    months.push(endOfMonth(subMonths(new Date(), i)))
  }
  months.sort((a, b) => a.getTime() - b.getTime())

  const oldestStartDate = startOfMonth(subMonths(new Date(), monthsCount - 1))
  const transactions = await transactionsColl.find({
    ...filter,
    walletId,
    date: { $gte: oldestStartDate },
  }).sort({ date: -1 }).toArray()

  let currentBalance = wallet.balance
  const recordedBalances: Record<string, number> = {}
  let txIndex = 0

  const reverseMonths = [...months].reverse()

  reverseMonths.forEach((monthEnd: Date) => {
    while (txIndex < transactions.length && transactions[txIndex].date > monthEnd) {
      const tx = transactions[txIndex]
      if (tx.type === "expense") {
        currentBalance += tx.amount
      } else if (tx.type === "income") {
        currentBalance -= tx.amount
      } else if (tx.type === "transfer") {
        if (tx.transferType === "debit") {
          currentBalance += tx.amount
        } else if (tx.transferType === "credit") {
          currentBalance -= tx.amount
        }
      }
      txIndex++
    }
    recordedBalances[monthEnd.getTime().toString()] = currentBalance
  })

  return months.map((monthEnd) => ({
    month: format(monthEnd, "MMM yy"),
    balance: (recordedBalances[monthEnd.getTime().toString()] || 0) / 100,
  }))
}

export const getSingleWalletBalanceHistory = cache(async (userId: string, walletId: string, monthsCount: number = 6) => {
  const scope = await getPrivateFinancialScope()
  return fetchSingleWalletBalanceHistory(userId, walletId, monthsCount, scope.organizationId)
})

async function fetchSingleWalletBalanceDailyHistory(
  userId: string,
  walletId: string,
  daysCount: number,
  orgId?: string | null
) {
  "use cache"
  cacheTag(`wallets-${userId}`, `transactions-${userId}`)
  cacheLife("minutes")

  const filter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
  const walletsColl = await getCollection<Wallet>("wallets")
  const wallet = await walletsColl.findOne({ _id: new ObjectId(walletId), ...filter })
  if (!wallet) return []

  const transactionsColl = await getCollection<Transaction>("transactions")
  // Generate day end dates
  const days: Date[] = []
  for (let i = 0; i < daysCount; i++) {
    days.push(endOfDay(subDays(new Date(), i)))
  }
  days.sort((a, b) => a.getTime() - b.getTime())

  const oldestStartDate = startOfDay(subDays(new Date(), daysCount - 1))
  const transactions = await transactionsColl.find({
    ...filter,
    walletId,
    date: { $gte: oldestStartDate },
  }).sort({ date: -1 }).toArray()

  let currentBalance = wallet.balance
  const recordedBalances: Record<string, number> = {}
  let txIndex = 0

  const reverseDays = [...days].reverse()

  reverseDays.forEach((dayEnd: Date) => {
    while (txIndex < transactions.length && transactions[txIndex].date > dayEnd) {
      const tx = transactions[txIndex]
      if (tx.type === "expense") {
        currentBalance += tx.amount
      } else if (tx.type === "income") {
        currentBalance -= tx.amount
      } else if (tx.type === "transfer") {
        if (tx.transferType === "debit") {
          currentBalance += tx.amount
        } else if (tx.transferType === "credit") {
          currentBalance -= tx.amount
        }
      }
      txIndex++
    }
    recordedBalances[dayEnd.getTime().toString()] = currentBalance
  })

  return days.map((dayEnd) => ({
    date: format(dayEnd, "yyyy-MM-dd"),
    balance: (recordedBalances[dayEnd.getTime().toString()] || 0) / 100,
  }))
}

export const getSingleWalletBalanceDailyHistory = cache(async (userId: string, walletId: string, daysCount: number = 90) => {
  const scope = await getPrivateFinancialScope()
  return fetchSingleWalletBalanceDailyHistory(userId, walletId, daysCount, scope.organizationId)
})
