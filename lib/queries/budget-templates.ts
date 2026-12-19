import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { getCollection } from "@/lib/db/collections"
import { getPrivateFinancialScope } from "@/lib/scope"
import { BudgetTemplate, TemplateRecommendation } from "@/types"
import { SYSTEM_BUDGET_TEMPLATES } from "@/lib/data"
import { computeTemplateRecommendation } from "@/lib/calculations/budget-recommendations"
import { serializeData } from "@/lib/utils"

async function fetchBudgetTemplates(userId: string, orgId?: string | null): Promise<BudgetTemplate[]> {
  "use cache"
  cacheTag(`budgets-${userId}`)
  cacheLife("minutes")

  const filter = orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }

  const templatesColl = await getCollection<BudgetTemplate>("budget_templates")
  const customTemplates = await templatesColl.find(filter).sort({ createdAt: -1 }).toArray()

  return [...SYSTEM_BUDGET_TEMPLATES, ...serializeData(customTemplates)]
}

export const getBudgetTemplates = cache(async (userId: string): Promise<BudgetTemplate[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchBudgetTemplates(userId, scope.organizationId)
})

async function fetchTemplateRecommendation(
  userId: string,
  orgId?: string | null
): Promise<TemplateRecommendation> {
  "use cache"
  cacheTag(`budgets-${userId}`, `transactions-${userId}`)
  cacheLife("minutes")

  return computeTemplateRecommendation(userId, orgId)
}

export const getTemplateRecommendation = cache(async (userId: string): Promise<TemplateRecommendation> => {
  const scope = await getPrivateFinancialScope()
  return fetchTemplateRecommendation(userId, scope.organizationId)
})
