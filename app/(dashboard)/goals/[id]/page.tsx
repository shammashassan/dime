import type * as React from "react"
import RouteLoading from "./loading"
import { Suspense } from "react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Goal Details",
  description: "View savings goal progress, contribution history, and projected completion.",
}
import { notFound } from "next/navigation"
import { requirePageAuth } from "@/lib/auth-guard"
import { getGoalById, getGoalContributions } from "@/lib/queries/goals"
import { getWallets } from "@/lib/queries/wallets"
import { GoalDetails } from "@/components/goals/goal-details"
import { serializeData } from "@/lib/utils"


interface PageProps {
  params: Promise<{ id: string }>
}

async function GoalDetailPageContent({ params }: PageProps) {
  const { id } = await params
  const session = await requirePageAuth()
  const userId = session.user.id

  const [goal, contributions, wallets] = await Promise.all([
    getGoalById(userId, id),
    getGoalContributions(id),
    getWallets(userId),
  ])

  if (!goal) {
    notFound()
  }

  return (
    <GoalDetails
      goal={serializeData(goal)}
      contributions={serializeData(contributions)}
      wallets={serializeData(wallets)}
    />
  )
}


export default function GoalDetailPage(props: React.ComponentProps<typeof GoalDetailPageContent>) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <GoalDetailPageContent {...props} />
    </Suspense>
  )
}
