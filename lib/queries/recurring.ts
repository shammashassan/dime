import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { getCollection } from "@/lib/db/collections"
import { ObjectId } from "mongodb"
import { RecurringRule } from "@/types"
import { getPrivateFinancialScope } from "@/lib/scope"
import { serializeData } from "@/lib/utils"

function buildScopeFilter(userId: string, orgId?: string | null) {
  return orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
}

async function fetchRecurringRules(
  userId: string,
  orgId?: string | null
): Promise<RecurringRule[]> {
  "use cache"
  cacheTag(`recurring-${userId}`, `dashboard-${userId}`)
  cacheLife("minutes")

  const recurringColl = await getCollection<RecurringRule>("recurring_rules")
  const docs = await recurringColl
    .find(buildScopeFilter(userId, orgId))
    .sort({ createdAt: -1 })
    .toArray()
  return serializeData(docs)
}

export async function fetchActiveRecurringRules(
  userId: string,
  orgId?: string | null
): Promise<RecurringRule[]> {
  "use cache"
  cacheTag(`recurring-${userId}`, `dashboard-${userId}`)
  cacheLife("minutes")

  const recurringColl = await getCollection<RecurringRule>("recurring_rules")
  const docs = await recurringColl
    .find({ ...buildScopeFilter(userId, orgId), isActive: true })
    .toArray()
  return serializeData(docs)
}

async function fetchRecurringRuleById(
  userId: string,
  ruleId: string,
  orgId?: string | null
): Promise<RecurringRule | null> {
  "use cache"
  cacheTag(`recurring-${userId}`, `dashboard-${userId}`)
  cacheLife("minutes")

  try {
    const recurringColl = await getCollection<RecurringRule>("recurring_rules")
    const doc = await recurringColl.findOne({
      _id: new ObjectId(ruleId),
      ...buildScopeFilter(userId, orgId),
    })
    return doc ? serializeData(doc) : null
  } catch {
    return null
  }
}

export const getRecurringRules = cache(async (userId: string): Promise<RecurringRule[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchRecurringRules(userId, scope.organizationId)
})

export const getActiveRecurringRules = cache(async (userId: string): Promise<RecurringRule[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchActiveRecurringRules(userId, scope.organizationId)
})

export const getRecurringRuleById = cache(async (userId: string, ruleId: string): Promise<RecurringRule | null> => {
  const scope = await getPrivateFinancialScope()
  return fetchRecurringRuleById(userId, ruleId, scope.organizationId)
})
