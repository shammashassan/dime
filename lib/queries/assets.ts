import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { ObjectId } from "mongodb"
import { getCollection } from "@/lib/db/collections"
import { Asset, AssetValuation } from "@/types"
import { getPrivateFinancialScope } from "@/lib/scope"
import { serializeData } from "@/lib/utils"
import { unstable_rethrow } from "next/navigation"

function buildScopeFilter(userId: string, orgId?: string | null) {
  return orgId
    ? { organizationId: orgId }
    : {
        userId,
        $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
      }
}

async function fetchAssets(userId: string, orgId?: string | null): Promise<Asset[]> {
  "use cache"
  cacheTag(`assets-${userId}`)
  cacheLife("minutes")

  const assetsColl = await getCollection<Asset>("assets")
  const docs = await assetsColl
    .find({
      ...buildScopeFilter(userId, orgId),
      status: "active",
    })
    .sort({ name: 1 })
    .toArray()
  return serializeData(docs)
}

export const getAssets = cache(async (): Promise<Asset[]> => {
  const scope = await getPrivateFinancialScope()
  return fetchAssets(scope.userId, scope.organizationId)
})

async function fetchAssetById(
  userId: string,
  id: string,
  orgId?: string | null
): Promise<Asset | null> {
  "use cache"
  cacheTag(`assets-${userId}`)
  cacheLife("minutes")

  if (!ObjectId.isValid(id)) return null
  const assetsColl = await getCollection<Asset>("assets")
  const asset = await assetsColl.findOne({
    _id: new ObjectId(id),
    ...buildScopeFilter(userId, orgId),
  })
  return asset ? serializeData(asset) : null
}

export const getAssetById = cache(async (id: string): Promise<Asset | null> => {
  try {
    const scope = await getPrivateFinancialScope()
    return await fetchAssetById(scope.userId, id, scope.organizationId)
  } catch (e) {
    unstable_rethrow(e)
    console.error("Error in getAssetById:", e)
    return null
  }
})

async function fetchAssetValuations(
  userId: string,
  assetId: string
): Promise<AssetValuation[]> {
  "use cache"
  cacheTag(`asset_valuations-${userId}`, `assets-${userId}`)
  cacheLife("minutes")

  const valuationsColl = await getCollection<AssetValuation>("asset_valuations")
  const docs = await valuationsColl.find({ assetId }).sort({ date: -1 }).toArray()
  return serializeData(docs)
}

export const getAssetValuations = cache(async (assetId: string): Promise<AssetValuation[]> => {
  try {
    const scope = await getPrivateFinancialScope()
    return await fetchAssetValuations(scope.userId, assetId)
  } catch {
    return []
  }
})

export async function fetchAssetsAndValuationsForScope(userId: string, orgId?: string | null) {
  "use cache"
  cacheTag(`assets-${userId}`, `asset_valuations-${userId}`)
  cacheLife("minutes")

  const filter = buildScopeFilter(userId, orgId)
  const [assetsColl, valuationsColl] = await Promise.all([
    getCollection<Asset>("assets"),
    getCollection<AssetValuation>("asset_valuations"),
  ])

  const assets = await assetsColl.find(filter).toArray()
  const assetIds = assets.map((a) => a._id.toString())

  const valuations =
    assetIds.length > 0
      ? await valuationsColl.find({ assetId: { $in: assetIds } }).sort({ date: -1 }).toArray()
      : []

  return { assets: serializeData(assets), valuations: serializeData(valuations) }
}

export const getAssetsAndValuationsForScope = cache(async () => {
  const scope = await getPrivateFinancialScope()
  return fetchAssetsAndValuationsForScope(scope.userId, scope.organizationId)
})
