import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { organizationSettingsCollection } from "@/lib/db/collections"
import { OrganizationSettings } from "@/types"
import { serializeData } from "@/lib/utils"

async function fetchOrganizationSettings(orgId: string): Promise<OrganizationSettings | null> {
  "use cache"
  cacheTag(`org-settings-${orgId}`, `organization-${orgId}`)
  cacheLife("hours")

  const doc = await organizationSettingsCollection.findOne({ organizationId: orgId })
  return doc ? serializeData(doc) : null
}

/**
 * Retrieves the settings for a specific organization.
 */
export const getOrganizationSettings = cache(async (orgId: string): Promise<OrganizationSettings | null> => {
  return fetchOrganizationSettings(orgId)
})
