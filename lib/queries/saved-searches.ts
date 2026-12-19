import "server-only"
import { cacheLife, cacheTag } from "next/cache"
import { savedSearchesCollection } from "@/lib/db/collections"
import type { SerializedSavedSearch } from "@/types"

/**
 * Cached per-user saved searches query for Server Components.
 */
export async function getSavedSearches(
  userId: string,
  organizationId?: string | null
): Promise<SerializedSavedSearch[]> {
  "use cache"
  cacheTag(`saved-searches-${userId}`)
  cacheLife("minutes")

  const scopeFilter = organizationId
    ? { organizationId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }

  const list = await savedSearchesCollection
    .find({
      ...scopeFilter,
      userId,
    })
    .sort({ createdAt: -1 })
    .toArray()

  return list.map((s) => ({
    id: s._id ? s._id.toString() : "",
    name: s.name,
    query: s.query,
    createdAt: s.createdAt ? s.createdAt.toISOString() : new Date().toISOString(),
    updatedAt: s.updatedAt ? s.updatedAt.toISOString() : new Date().toISOString(),
  }))
}
