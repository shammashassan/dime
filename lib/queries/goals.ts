import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { getCollection } from "@/lib/db/collections"
import { ObjectId } from "mongodb"
import { Goal, Transaction } from "@/types"
import { getPrivateFinancialScope } from "@/lib/scope"
import { serializeData } from "@/lib/utils"

export async function fetchGoals(userId: string, orgId?: string | null): Promise<Goal[]> {
  "use cache"
  cacheTag(`goals-${userId}`)
  cacheLife("minutes")

  const filter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
  const goalsColl = await getCollection<Goal>("goals")
  const docs = await goalsColl.find(filter).sort({ targetDate: 1 }).toArray()
  return serializeData(docs)
}

export const getGoals = cache(async (userId: string): Promise<Goal[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchGoals(userId, scope.organizationId)
})

async function fetchGoalById(userId: string, id: string, orgId?: string | null): Promise<Goal | null> {
  "use cache"
  cacheTag(`goals-${userId}`)
  cacheLife("minutes")

  try {
    const filter = orgId
      ? { organizationId: orgId }
      : {
          userId,
          $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
        }
    const goalsColl = await getCollection<Goal>("goals")
    const doc = await goalsColl.findOne({ _id: new ObjectId(id), ...filter })
    return doc ? serializeData(doc) : null
  } catch {
    return null
  }
}

export const getGoalById = cache(async (userId: string, id: string): Promise<Goal | null> => {
  const scope = await getPrivateFinancialScope()
  return fetchGoalById(userId, id, scope.organizationId)
})

async function fetchGoalContributions(
  userId: string,
  goalId: string,
  orgId?: string | null
): Promise<Transaction[]> {
  "use cache"
  cacheTag(`goals-${userId}`, `transactions-${userId}`)
  cacheLife("minutes")

  const filter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
  const transactionsColl = await getCollection<Transaction>("transactions")
  return serializeData(
    await transactionsColl
      .find({ ...filter, goalId })
      .sort({ date: -1 })
      .toArray()
  )
}

// Contributions are just transactions tagged with this goal's id (see contributeToGoal
// in lib/actions/goals.ts, which logs an expense transaction with goalId set).
export const getGoalContributions = cache(async (goalId: string): Promise<Transaction[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchGoalContributions(scope.userId, goalId, scope.organizationId)
})
