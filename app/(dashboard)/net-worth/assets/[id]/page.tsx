import type * as React from "react"
import RouteLoading from "./loading"
import { Suspense } from "react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Asset Details",
  description: "View valuation history and asset information.",
}
import { notFound } from "next/navigation"
import { requirePageAuth } from "@/lib/auth-guard"
import { getAssetById, getAssetValuations } from "@/lib/queries/assets"
import { AssetDetails } from "@/components/net-worth/asset-details"
import { serializeData } from "@/lib/utils"

import {
  calculateAssetValuationMetrics,
  generateAssetValuationBriefing,
} from "@/lib/calculations/asset-valuation"

async function AssetDetailPageContent({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  await requirePageAuth()

  const asset = await getAssetById(id)
  if (!asset) {
    notFound()
  }

  const valuations = await getAssetValuations(id)
  const metrics = calculateAssetValuationMetrics(asset, valuations)
  const briefing = await generateAssetValuationBriefing(
    asset.name,
    asset.category,
    metrics,
    asset.currency
  )

  return (
    <AssetDetails
      asset={serializeData(asset)}
      valuations={serializeData(valuations)}
      valuationMetrics={serializeData(metrics)}
      valuationBriefing={serializeData(briefing)}
    />
  )
}


export default function AssetDetailPage(props: React.ComponentProps<typeof AssetDetailPageContent>) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <AssetDetailPageContent {...props} />
    </Suspense>
  )
}
