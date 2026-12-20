import RouteLoading from "./loading"
import { Suspense } from "react"
import type { Metadata } from "next"
import { requirePageAuth } from "@/lib/auth-guard"
import { getNetWorthPageData } from "@/lib/queries/net-worth"
import { NetWorthOverview } from "@/components/net-worth/net-worth-overview"

export const metadata: Metadata = {
  title: "Net Worth",
  description: "Track your total assets, liabilities, and net worth growth over time.",
}

async function NetWorthPageContent() {
  await requirePageAuth()
  const { viewModel, historyData, assets } = await getNetWorthPageData()

  return (
    <NetWorthOverview
      viewModel={viewModel}
      historyData={historyData}
      assets={assets}
    />
  )
}

export default function NetWorthPage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <NetWorthPageContent />
    </Suspense>
  )
}
