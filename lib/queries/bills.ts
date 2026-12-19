import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { getCollection } from "@/lib/db/collections"
import { BillInstance } from "@/types"
import { getPrivateFinancialScope } from "@/lib/scope"
import { serializeData } from "@/lib/utils"

async function fetchBillInstances(
  userId: string,
  orgId?: string | null
): Promise<BillInstance[]> {
  "use cache"
  cacheTag(`recurring-${userId}`, `dashboard-${userId}`)
  cacheLife("minutes")

  const scopeFilter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }

  const billsColl = await getCollection<BillInstance>("bill_instances")
  const docs = await billsColl.find(scopeFilter).sort({ dueDate: 1 }).toArray()
  return serializeData(docs)
}

export const getBillInstances = cache(async (): Promise<BillInstance[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchBillInstances(scope.userId, scope.organizationId)
})

async function fetchBillInstancesByRuleId(
  userId: string,
  ruleId: string,
  orgId?: string | null
): Promise<BillInstance[]> {
  "use cache"
  cacheTag(`recurring-${userId}`, `dashboard-${userId}`)
  cacheLife("minutes")

  const scopeFilter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }

  const billsColl = await getCollection<BillInstance>("bill_instances")
  const docs = await billsColl.find({ ruleId, ...scopeFilter }).sort({ dueDate: -1 }).toArray()
  return serializeData(docs)
}

export const getBillInstancesByRuleId = cache(async (ruleId: string): Promise<BillInstance[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchBillInstancesByRuleId(scope.userId, ruleId, scope.organizationId)
})
