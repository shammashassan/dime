import { Suspense } from "react"
import type { Metadata } from "next"
import { requirePageAuth } from "@/lib/auth-guard"
import { getNotificationsForUser } from "@/lib/queries/notifications"
import { NotificationsContent } from "@/components/notifications/notifications-view"
import { Notification } from "@/types"
import NotificationsLoading from "./loading"

export const metadata: Metadata = {
  title: "Notifications",
  description: "View and manage your activities and alerts.",
}

async function NotificationsPageContent() {
  const session = await requirePageAuth()
  const initialNotifications = await getNotificationsForUser(session.user.id)
  return (
    <NotificationsContent
      initialNotifications={initialNotifications as unknown as Notification[]}
    />
  )
}

export default function NotificationsPage() {
  return (
    <Suspense fallback={<NotificationsLoading />}>
      <NotificationsPageContent />
    </Suspense>
  )
}
