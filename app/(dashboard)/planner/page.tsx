import { Suspense } from "react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Financial Planner",
  description: "Simulate future scenarios, stress-test your finances, and plan major life decisions.",
}
import { requirePageAuth } from "@/lib/auth-guard"
import { getPlannerBaselineData, getPlannerScenarios } from "@/lib/queries/planner"
import { PlannerClient } from "@/components/planner/planner-client"
import { serializeData } from "@/lib/utils"
import PlannerLoading from "./loading"

async function PlannerPageContent() {
  const session = await requirePageAuth()
  const userId = session.user.id

  const [baseline, savedScenarios] = await Promise.all([
    getPlannerBaselineData(userId),
    getPlannerScenarios(userId),
  ])

  const serializedBaseline = serializeData(baseline)
  const serializedScenarios = serializeData(savedScenarios)

  return (
    <PlannerClient
      baseline={serializedBaseline}
      savedScenarios={serializedScenarios}
    />
  )
}


export default function PlannerPage() {
  return (
    <Suspense fallback={<PlannerLoading />}>
      <PlannerPageContent />
    </Suspense>
  )
}
