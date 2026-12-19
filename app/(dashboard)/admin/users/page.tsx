import type { Metadata } from "next"
import { Suspense } from "react"
import { Shield } from "lucide-react"

export const metadata: Metadata = {
  title: "User Management",
  description: "Manage system users, active accounts, update roles, and review account permissions.",
}

import { requirePageAdmin } from "@/lib/auth-guard"
import { getAdminUsers, AdminUser } from "@/lib/queries/admin"
import { AdminStats } from "@/components/admin/admin-stats"
import { UsersTable } from "@/components/admin/users-table"
import { BannedTable } from "@/components/admin/banned-table"
import { AdminUsersTabs } from "@/components/admin/admin-users-tabs"
import { serializeData } from "@/lib/utils"

import { StatsSkeleton, TableSkeleton } from "./loading"

async function AdminUsersTabsContent({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const [{ tab }, session, rawUsers] = await Promise.all([
    searchParams,
    requirePageAdmin(),
    getAdminUsers(),
  ])

  const currentUserId = session.user.id
  const currentUserRole = session.user.role || "user"

  const users = serializeData(rawUsers)
  const activeUsers = users.filter((u: AdminUser) => !u.banned)
  const adminUsers = users.filter((u: AdminUser) => u.role === "admin")

  return (
    <AdminUsersTabs
      defaultTab={tab || "active"}
      activeTab={
        <Suspense fallback={<TableSkeleton />}>
          <UsersTable
            users={activeUsers}
            currentUserRole={currentUserRole}
            currentUserId={currentUserId}
          />
        </Suspense>
      }
      bannedTab={
        <Suspense fallback={<TableSkeleton />}>
          <BannedTable users={users} />
        </Suspense>
      }
      adminsTab={
        <Suspense fallback={<TableSkeleton />}>
          <UsersTable
            users={adminUsers}
            currentUserRole={currentUserRole}
            currentUserId={currentUserId}
          />
        </Suspense>
      }
      allTab={
        <Suspense fallback={<TableSkeleton />}>
          <UsersTable
            users={users}
            currentUserRole={currentUserRole}
            currentUserId={currentUserId}
          />
        </Suspense>
      }
    />
  )
}

export default function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  return (
    <div className="flex flex-col gap-6 w-full">
      {/* Static Title Shell */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="p-3 bg-primary/10 text-primary rounded-2xl shrink-0 mt-0.5">
            <Shield className="size-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground">User Management</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Manage registered users, active accounts, roles, and access permissions.
            </p>
          </div>
        </div>
      </div>

      {/* Stats Section */}
      <Suspense fallback={<StatsSkeleton />}>
        <AdminStats />
      </Suspense>

      {/* Tabs list */}
      <Suspense fallback={<TableSkeleton />}>
        <AdminUsersTabsContent searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
