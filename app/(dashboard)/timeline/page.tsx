import type * as React from "react"
import { Suspense } from "react"
import type { Metadata } from "next"
import { requirePageAuth } from "@/lib/auth-guard"
import { getTimelineData } from "@/lib/queries/timeline"
import { TimelineClient } from "@/components/timeline/timeline-client"
import { serializeData } from "@/lib/utils"
import TimelineLoading from "./loading"
import type { TimelineEventCategory } from "@/types"

export const metadata: Metadata = {
  title: "Financial Timeline",
  description: "Chronological narrative of your financial journey, transactions, debt milestones, and goals.",
}

async function TimelinePageContent({
  searchParams,
}: {
  searchParams: Promise<{
    category?: string
    search?: string
    from?: string
    to?: string
  }>
}) {
  const session = await requirePageAuth()
  const resolvedParams = await searchParams

  const data = await getTimelineData(session.user.id, {
    category: resolvedParams.category as TimelineEventCategory | undefined,
    search: resolvedParams.search,
    from: resolvedParams.from,
    to: resolvedParams.to,
  })

  return <TimelineClient initialData={serializeData(data)} />
}


export default function TimelinePage(props: React.ComponentProps<typeof TimelinePageContent>) {
  return (
    <Suspense fallback={<TimelineLoading />}>
      <TimelinePageContent {...props} />
    </Suspense>
  )
}
