"use server"

import { requireApprovedUser } from "@/lib/auth-guard"
import { getCollection } from "@/lib/db/collections"
import { assetSchema, AssetInput, assetValuationSchema, AssetValuationInput } from "@/lib/schemas/asset.schema"
import { Asset, AssetValuation } from "@/types"
import { ObjectId } from "mongodb"
import { updateTag } from "next/cache"
import { getFinancialScope, getScopeFilter } from "@/lib/scope"
import { db } from "@/lib/db/client"
import { Role } from "@/lib/permissions"

async function checkWritePermission() {
  const scope = await getFinancialScope()
  if (scope.isOrganization) {
    const member = await db.collection("member").findOne({
      userId: scope.userId,
      organizationId: scope.organizationId,
    })
    const role = (member?.role as Role) || "member"
    if (role === "viewer") {
      throw new Error("Unauthorized: Viewers cannot make modifications.")
    }
  }
  return scope
}

export async function createAsset(input: AssetInput) {
  try {
    await requireApprovedUser()
    const scope = await checkWritePermission()
    const validated = assetSchema.parse(input)

    const assetsColl = await getCollection<Asset>("assets")
    
    const asset: Omit<Asset, "_id"> = {
      userId: scope.userId,
      organizationId: scope.organizationId,
      name: validated.name,
      kind: validated.kind,
      category: validated.category,
      currency: validated.currency,
      currentValue: validated.currentValue,
      valuationMethod: validated.valuationMethod,
      ownershipPercentage: validated.ownershipPercentage,
      acquiredAt: validated.acquiredAt || undefined,
      symbol: validated.symbol || undefined,
      notes: validated.notes,
      status: validated.status,
      isArchived: validated.isArchived,
      createdAt: new Date(),
      updatedAt: new Date(),
      version: 1
    }

    const result = await assetsColl.insertOne(asset as Asset)
    const assetId = result.insertedId.toString()

    // Create initial valuation point to establish historical baseline
    const valuationsColl = await getCollection<AssetValuation>("asset_valuations")
    const initialValuation: Omit<AssetValuation, "_id"> = {
      assetId,
      userId: scope.userId,
      organizationId: scope.organizationId,
      date: validated.acquiredAt || new Date(),
      value: validated.currentValue,
      source: "manual",
      notes: "Initial asset setup value",
      createdAt: new Date()
    }
    await valuationsColl.insertOne(initialValuation as AssetValuation)

    updateTag(`assets-${scope.userId}`)
    updateTag(`asset_valuations-${scope.userId}`)
    updateTag(`dashboard-${scope.userId}`)
    updateTag(`net-worth-${scope.userId}`)

    return { success: true, id: assetId }
  } catch (err: unknown) {
    return { success: false, error: (err as { message?: string })?.message || "Failed to create asset" }
  }
}

export async function updateAsset(id: string, input: AssetInput) {
  try {
    await requireApprovedUser()
    const scope = await checkWritePermission()
    const validated = assetSchema.parse(input)

    const assetsColl = await getCollection<Asset>("assets")
    const assetOid = new ObjectId(id)

    const existing = await assetsColl.findOne({ _id: assetOid, ...getScopeFilter(scope) })
    if (!existing) {
      return { success: false, error: "Asset not found" }
    }

    // If currentValue changed, add a new valuation record to the timeline
    if (existing.currentValue !== validated.currentValue) {
      const valuationsColl = await getCollection<AssetValuation>("asset_valuations")
      const valuation: Omit<AssetValuation, "_id"> = {
        assetId: id,
        userId: scope.userId,
        organizationId: scope.organizationId,
        date: new Date(),
        value: validated.currentValue,
        source: "manual",
        notes: "Value updated during asset edit",
        createdAt: new Date()
      }
      await valuationsColl.insertOne(valuation as AssetValuation)
    }

    await assetsColl.updateOne(
      { _id: assetOid },
      {
        $set: {
          name: validated.name,
          kind: validated.kind,
          category: validated.category,
          currency: validated.currency,
          currentValue: validated.currentValue,
          valuationMethod: validated.valuationMethod,
          ownershipPercentage: validated.ownershipPercentage,
          acquiredAt: validated.acquiredAt || undefined,
          symbol: validated.symbol || undefined,
          notes: validated.notes,
          status: validated.status,
          isArchived: validated.isArchived,
          updatedAt: new Date(),
          updatedBy: scope.userId
        },
        $inc: { version: 1 }
      }
    )

    updateTag(`assets-${scope.userId}`)
    updateTag(`asset_valuations-${scope.userId}`)
    updateTag(`dashboard-${scope.userId}`)
    updateTag(`net-worth-${scope.userId}`)

    return { success: true }
  } catch (err: unknown) {
    return { success: false, error: (err as { message?: string })?.message || "Failed to update asset" }
  }
}

export async function archiveAsset(id: string) {
  try {
    await requireApprovedUser()
    const scope = await checkWritePermission()

    const assetsColl = await getCollection<Asset>("assets")
    const assetOid = new ObjectId(id)

    const existing = await assetsColl.findOne({ _id: assetOid, ...getScopeFilter(scope) })
    if (!existing) {
      return { success: false, error: "Asset not found" }
    }

    await assetsColl.updateOne(
      { _id: assetOid },
      {
        $set: {
          status: "archived",
          isArchived: true,
          updatedAt: new Date()
        }
      }
    )

    updateTag(`assets-${scope.userId}`)
    updateTag(`dashboard-${scope.userId}`)
    updateTag(`net-worth-${scope.userId}`)

    return { success: true }
  } catch (err: unknown) {
    return { success: false, error: (err as { message?: string })?.message || "Failed to archive asset" }
  }
}

export async function unarchiveAsset(id: string) {
  try {
    await requireApprovedUser()
    const scope = await checkWritePermission()

    const assetsColl = await getCollection<Asset>("assets")
    const assetOid = new ObjectId(id)

    const existing = await assetsColl.findOne({ _id: assetOid, ...getScopeFilter(scope) })
    if (!existing) {
      return { success: false, error: "Asset not found" }
    }

    await assetsColl.updateOne(
      { _id: assetOid },
      {
        $set: {
          status: "active",
          isArchived: false,
          updatedAt: new Date()
        }
      }
    )

    updateTag(`assets-${scope.userId}`)
    updateTag(`dashboard-${scope.userId}`)
    updateTag(`net-worth-${scope.userId}`)

    return { success: true }
  } catch (err: unknown) {
    return { success: false, error: (err as { message?: string })?.message || "Failed to unarchive asset" }
  }
}

export async function deleteAsset(id: string) {
  try {
    await requireApprovedUser()
    const scope = await checkWritePermission()

    const assetsColl = await getCollection<Asset>("assets")
    const assetOid = new ObjectId(id)

    const deleted = await assetsColl.findOneAndDelete({ _id: assetOid, ...getScopeFilter(scope) })
    if (!deleted) {
      return { success: false, error: "Asset not found" }
    }

    // Delete all associated valuation records
    const valuationsColl = await getCollection<AssetValuation>("asset_valuations")
    await valuationsColl.deleteMany({ assetId: id })

    updateTag(`assets-${scope.userId}`)
    updateTag(`asset_valuations-${scope.userId}`)
    updateTag(`dashboard-${scope.userId}`)
    updateTag(`net-worth-${scope.userId}`)

    return { success: true }
  } catch (err: unknown) {
    return { success: false, error: (err as { message?: string })?.message || "Failed to delete asset" }
  }
}

export async function addAssetValuation(input: AssetValuationInput) {
  try {
    await requireApprovedUser()
    const scope = await checkWritePermission()
    const validated = assetValuationSchema.parse(input)

    const assetsColl = await getCollection<Asset>("assets")
    const assetOid = new ObjectId(validated.assetId)

    const asset = await assetsColl.findOne({ _id: assetOid, ...getScopeFilter(scope) })
    if (!asset) {
      return { success: false, error: "Asset not found" }
    }

    const valuationsColl = await getCollection<AssetValuation>("asset_valuations")
    const valuation: Omit<AssetValuation, "_id"> = {
      assetId: validated.assetId,
      userId: scope.userId,
      organizationId: scope.organizationId,
      date: validated.date,
      value: validated.value,
      source: validated.source,
      notes: validated.notes,
      createdAt: new Date()
    }

    await valuationsColl.insertOne(valuation as AssetValuation)

    // Re-query the latest valuation of the asset to denormalize the currentValue
    const latestVal = await valuationsColl.findOne(
      { assetId: validated.assetId },
      { sort: { date: -1 } }
    )

    if (latestVal) {
      await assetsColl.updateOne(
        { _id: assetOid },
        {
          $set: {
            currentValue: latestVal.value,
            updatedAt: new Date()
          }
        }
      )
    }

    updateTag(`assets-${scope.userId}`)
    updateTag(`asset_valuations-${scope.userId}`)
    updateTag(`dashboard-${scope.userId}`)
    updateTag(`net-worth-${scope.userId}`)

    return { success: true }
  } catch (err: unknown) {
    return { success: false, error: (err as { message?: string })?.message || "Failed to add valuation record" }
  }
}

export async function deleteAssetValuation(valuationId: string) {
  try {
    await requireApprovedUser()
    const scope = await checkWritePermission()

    const valuationsColl = await getCollection<AssetValuation>("asset_valuations")
    const valOid = new ObjectId(valuationId)

    const valuation = await valuationsColl.findOne({ _id: valOid })
    if (!valuation) {
      return { success: false, error: "Valuation record not found" }
    }

    // Verify that the user has scope access to the associated asset
    const assetsColl = await getCollection<Asset>("assets")
    const assetOid = new ObjectId(valuation.assetId)
    const asset = await assetsColl.findOne({ _id: assetOid, ...getScopeFilter(scope) })
    if (!asset) {
      return { success: false, error: "Unauthorized" }
    }

    await valuationsColl.deleteOne({ _id: valOid })

    // Re-query the latest valuation of the asset to update currentValue
    const latestVal = await valuationsColl.findOne(
      { assetId: valuation.assetId },
      { sort: { date: -1 } }
    )

    await assetsColl.updateOne(
      { _id: assetOid },
      {
        $set: {
          currentValue: latestVal ? latestVal.value : 0,
          updatedAt: new Date()
        }
      }
    )

    updateTag(`assets-${scope.userId}`)
    updateTag(`asset_valuations-${scope.userId}`)
    updateTag(`dashboard-${scope.userId}`)
    updateTag(`net-worth-${scope.userId}`)

    return { success: true }
  } catch (err: unknown) {
    return { success: false, error: (err as { message?: string })?.message || "Failed to delete valuation record" }
  }
}

export async function syncAssetMarketPriceAction(params: {
  assetId: string
  symbol: string
  quantity?: number
}) {
  try {
    await requireApprovedUser()
    const scope = await checkWritePermission()

    const assetsColl = await getCollection<Asset>("assets")
    const assetOid = new ObjectId(params.assetId)
    const asset = await assetsColl.findOne({ _id: assetOid, ...getScopeFilter(scope) })
    if (!asset) {
      return { success: false, error: "Asset not found or unauthorized" }
    }

    let assetType = "stock"
    if (asset.category === "crypto") assetType = "crypto"
    else if (asset.category === "gold") assetType = "commodity"

    const { getMarketPrice } = await import("@/lib/services/market-prices")
    const priceInCents = await getMarketPrice(params.symbol, assetType, undefined, asset.currency)
    if (priceInCents === null || priceInCents <= 0) {
      return { success: false, error: `Could not fetch live market quote for "${params.symbol}"` }
    }

    let newValueCents = priceInCents
    if (params.quantity && params.quantity > 0) {
      newValueCents = Math.round(params.quantity * priceInCents)
    }
    const ownershipFactor = (asset.ownershipPercentage || 100) / 100
    newValueCents = Math.round(newValueCents * ownershipFactor)

    const valuationsColl = await getCollection<AssetValuation>("asset_valuations")
    const valuation: Omit<AssetValuation, "_id"> = {
      assetId: params.assetId,
      userId: scope.userId,
      organizationId: scope.organizationId,
      date: new Date(),
      value: newValueCents,
      source: "market",
      notes: `Market sync: ${params.symbol} @ ${(priceInCents / 100).toFixed(2)} ${asset.currency}${params.quantity ? ` (${params.quantity} units)` : ""}`,
      createdAt: new Date(),
    }
    await valuationsColl.insertOne(valuation as AssetValuation)

    await assetsColl.updateOne(
      { _id: assetOid },
      {
        $set: {
          currentValue: newValueCents,
          valuationMethod: "market",
          symbol: params.symbol,
          updatedAt: new Date(),
        },
      }
    )

    updateTag(`assets-${scope.userId}`)
    updateTag(`asset_valuations-${scope.userId}`)
    updateTag(`net-worth-${scope.userId}`)
    updateTag(`dashboard-${scope.userId}`)
    updateTag(`net-worth-${scope.userId}`)

    return {
      success: true,
      priceInCents,
      newValueCents,
      symbol: params.symbol,
    }
  } catch (err: unknown) {
    return { success: false, error: (err as { message?: string })?.message || "Failed to sync market valuation" }
  }
}
