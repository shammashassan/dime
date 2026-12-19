import "server-only"
import { cacheLife, cacheTag } from "next/cache"
import { notificationsCollection } from "@/lib/db/collections"

export type SerializedNotification = {
  _id: string
  userId: string
  title: string
  message: string
  type: string
  link: string | null
  image: string | null
  readAt: string | null
  dismissedAt: string | null
  archivedAt: string | null
  createdAt: string | null
  updatedAt: string | null
}

/**
 * Cached per-user notifications query for Server Components and layout hydration.
 */
export async function getNotificationsForUser(userId: string): Promise<SerializedNotification[]> {
  "use cache"
  cacheTag(`notifications-${userId}`)
  cacheLife("minutes")

  const items = await notificationsCollection
    .find({
      userId,
      deletedAt: { $exists: false },
    })
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray()

  return items.map((item) => ({
    _id: item._id.toString(),
    userId: item.userId || "",
    title: item.title,
    message: item.message,
    type: item.type,
    link: item.link || null,
    image: item.image || null,
    readAt: item.readAt ? item.readAt.toISOString() : null,
    dismissedAt: item.dismissedAt ? item.dismissedAt.toISOString() : null,
    archivedAt: item.archivedAt ? item.archivedAt.toISOString() : null,
    createdAt: item.createdAt ? item.createdAt.toISOString() : null,
    updatedAt: item.updatedAt ? item.updatedAt.toISOString() : null,
  }))
}
