"use client"

import { useEffect } from "react"
import { Notification } from "@/types"
import { useNotifications } from "@/components/notifications/notifications-provider"

export function NotificationsHydrator({
  notifications,
}: {
  notifications: Notification[]
}) {
  const { hydrateNotifications } = useNotifications()

  useEffect(() => {
    hydrateNotifications(notifications)
  }, [hydrateNotifications, notifications])

  return null
}
