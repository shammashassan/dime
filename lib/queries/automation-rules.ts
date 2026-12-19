import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { getCollection } from "@/lib/db/collections"
import { ObjectId } from "mongodb"
import { AutomationRule, AutomationJob } from "@/types"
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

async function fetchAutomationRules(userId: string, orgId?: string | null): Promise<AutomationRule[]> {
  "use cache"
  cacheTag(`automation-rules-${userId}`)
  cacheLife("minutes")

  const rulesColl = await getCollection<AutomationRule>("automation_rules")
  const docs = await rulesColl.find(buildScopeFilter(userId, orgId)).sort({ priority: -1 }).toArray()
  return serializeData(docs)
}

export const getAutomationRules = cache(async (userId: string): Promise<AutomationRule[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchAutomationRules(userId, scope.organizationId)
})

async function fetchAutomationRuleById(
  userId: string,
  ruleId: string,
  orgId?: string | null
): Promise<AutomationRule | null> {
  "use cache"
  cacheTag(`automation-rules-${userId}`)
  cacheLife("minutes")

  if (!ObjectId.isValid(ruleId)) return null
  const rulesColl = await getCollection<AutomationRule>("automation_rules")
  const doc = await rulesColl.findOne({ _id: new ObjectId(ruleId), ...buildScopeFilter(userId, orgId) })
  return doc ? serializeData(doc) : null
}

export const getAutomationRuleById = cache(async (userId: string, ruleId: string): Promise<AutomationRule | null> => {
  try {
    const scope = await getPrivateFinancialScope()
    return await fetchAutomationRuleById(userId, ruleId, scope.organizationId)
  } catch {
    return null
  }
})

async function fetchAutomationJobs(userId: string, orgId?: string | null): Promise<AutomationJob[]> {
  "use cache"
  cacheTag(`automation-rules-${userId}`)
  cacheLife("minutes")

  const jobsColl = await getCollection<AutomationJob>("automation_jobs")
  const docs = await jobsColl.find(buildScopeFilter(userId, orgId)).sort({ createdAt: -1 }).toArray()
  return serializeData(docs)
}

export const getAutomationJobs = cache(async (userId: string): Promise<AutomationJob[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchAutomationJobs(userId, scope.organizationId)
})

async function fetchAutomationJobById(
  userId: string,
  jobId: string,
  orgId?: string | null
): Promise<AutomationJob | null> {
  "use cache"
  cacheTag(`automation-rules-${userId}`)
  cacheLife("minutes")

  if (!ObjectId.isValid(jobId)) return null
  const jobsColl = await getCollection<AutomationJob>("automation_jobs")
  const doc = await jobsColl.findOne({ _id: new ObjectId(jobId), ...buildScopeFilter(userId, orgId) })
  return doc ? serializeData(doc) : null
}

export const getAutomationJobById = cache(async (userId: string, jobId: string): Promise<AutomationJob | null> => {
  try {
    const scope = await getPrivateFinancialScope()
    return await fetchAutomationJobById(userId, jobId, scope.organizationId)
  } catch {
    return null
  }
})
