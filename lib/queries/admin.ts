import { cache } from "react"
import { cacheLife, cacheTag } from "next/cache"
import { ObjectId } from "mongodb"
import { getCollection } from "@/lib/db/collections"

export interface AdminUser {
  _id: ObjectId | string
  id: string
  name: string
  email: string
  username?: string
  role: string
  banned?: boolean
  banReason?: string
  banExpires?: Date | number | null
  createdAt: Date
  image?: string
}

async function fetchAdminStats() {
  "use cache"
  cacheTag("admin-users")
  cacheLife("minutes")

  const usersColl = await getCollection<AdminUser>("user")
  const [result] = await usersColl
    .aggregate<{
      totalActive: Array<{ count: number }>
      banned: Array<{ count: number }>
      admins: Array<{ count: number }>
    }>([
      {
        $facet: {
          totalActive: [
            { $match: { $or: [{ banned: false }, { banned: { $exists: false } }] } },
            { $count: "count" },
          ],
          banned: [{ $match: { banned: true } }, { $count: "count" }],
          admins: [{ $match: { role: "admin" } }, { $count: "count" }],
        },
      },
    ])
    .toArray()

  return {
    totalActive: result?.totalActive[0]?.count ?? 0,
    banned: result?.banned[0]?.count ?? 0,
    admins: result?.admins[0]?.count ?? 0,
  }
}

export const getAdminStats = cache(async () => {
  return fetchAdminStats()
})

async function fetchAdminUsers(): Promise<AdminUser[]> {
  "use cache"
  cacheTag("admin-users")
  cacheLife("minutes")

  const usersColl = await getCollection<AdminUser>("user")
  const users = await usersColl.find().sort({ createdAt: -1 }).toArray()
  return users.map((user) => ({
    ...user,
    id: user.id || (user._id ? user._id.toString() : ""),
    _id: user._id ? user._id.toString() : "",
  }))
}

export const getAdminUsers = cache(async (): Promise<AdminUser[]> => {
  return fetchAdminUsers()
})
