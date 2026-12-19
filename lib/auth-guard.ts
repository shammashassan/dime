import { cache } from "react"
import { headers } from "next/headers"
import { connection } from "next/server"
import { cacheLife } from "next/cache"
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"

/**
 * Private-cached session read for Server Component rendering (layouts & pages).
 * Matches Better Auth's 5-minute cookieCache. Never shared across users on the server.
 */
async function readPrivateSession() {
  "use cache: private"
  cacheLife({ stale: 300 })

  try {
    return await auth.api.getSession({ headers: await headers() })
  } catch {
    return null
  }
}

export const getPrivateSession = cache(async () => {
  return readPrivateSession()
})

/**
 * Live session read for Server Actions and Route Handlers.
 * Calls connection() + headers() so mutations/APIs NEVER read cached session state.
 */
export const getLiveSession = cache(async () => {
  await connection()
  return await auth.api.getSession({ headers: await headers() })
})

/**
 * Alias kept for backwards compatibility with existing live callers.
 */
export const getCachedSession = getLiveSession

/**
 * Server Component page/layout guard using private-cached session.
 */
export const requirePageAuth = cache(async () => {
  const session = await getPrivateSession()
  if (!session?.user) redirect("/sign-in")
  return session
})

/**
 * Server Component page/layout admin guard using private-cached session.
 */
export const requirePageAdmin = cache(async () => {
  const session = await requirePageAuth()
  if (session.user.role !== "admin") redirect("/dashboard")
  return session
})

/**
 * Live guards for Server Actions and Route Handlers.
 * NEVER use cached session reads here.
 */
export const requireAuth = cache(async () => {
  const session = await getLiveSession()
  if (!session?.user) redirect("/sign-in")
  return session
})

export const requireApprovedUser = requireAuth

export const requireAdmin = cache(async () => {
  const session = await requireApprovedUser()
  if (session.user.role !== "admin") redirect("/dashboard")
  return session
})
