import { Suspense } from "react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Financial Health",
  description: "Assess your financial health score, emergency savings, and debt-to-income ratio.",
}
import { requirePageAuth } from "@/lib/auth-guard"
import { getFinancialHealthData } from "@/lib/queries/financial-health"
import { HealthClient } from "@/components/health/health-client"
import { serializeData } from "@/lib/utils"
import HealthLoading from "./loading"

async function HealthPageContent() {
  const session = await requirePageAuth()
  const userId = session.user.id

  const healthData = await getFinancialHealthData(userId)
  const serializedData = serializeData(healthData)

  return <HealthClient data={serializedData} />
}


export default function HealthPage() {
  return (
    <Suspense fallback={<HealthLoading />}>
      <HealthPageContent />
    </Suspense>
  )
}
