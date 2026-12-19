import { Suspense } from "react"
import { getPrivateSession, requirePageAuth } from "@/lib/auth-guard"
import { getNotificationsForUser } from "@/lib/queries/notifications"
import { Notification } from "@/types"
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar"
import { DashboardSidebar } from "@/components/layout/dashboard-sidebar"
import { DashboardHeader } from "@/components/layout/dashboard-header"
import { ImpersonationBanner } from "@/components/layout/impersonation-banner"
import { SiteFooter } from "@/components/layout/site-footer"
import { WorkspaceLoader } from "@/components/layout/workspace-loader"
import { NotificationsProvider } from "@/components/notifications/notifications-provider"
import { NotificationsHydrator } from "@/components/notifications/notifications-hydrator"
import { KeyboardShortcutsProvider } from "@/components/keyboard/keyboard-shortcuts-provider"
import { NuqsAdapter } from "nuqs/adapters/next/app"

async function AuthGuard() {
  await requirePageAuth()
  return null
}

async function CachedSiteHeader() {
  const session = await getPrivateSession()
  const isAdmin = session?.user?.role === "admin"
  return <DashboardHeader initialIsAdmin={isAdmin} />
}

async function CachedAppSidebar() {
  const session = await getPrivateSession()
  const user = session?.user
  const initialUser = user
    ? {
        name: user.name,
        email: user.email,
        image: user.image,
        role: user.role,
      }
    : null
  return <DashboardSidebar initialUser={initialUser} />
}

async function NotificationsSeeder() {
  const session = await getPrivateSession()
  if (!session?.user?.id) return null
  const notifications = await getNotificationsForUser(session.user.id)
  return (
    <NotificationsHydrator
      notifications={notifications as unknown as Notification[]}
    />
  )
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <NuqsAdapter>
      <NotificationsProvider expectServerSeed>
        <Suspense fallback={null}>
          <AuthGuard />
        </Suspense>
        <Suspense fallback={null}>
          <NotificationsSeeder />
        </Suspense>
        <div className="[--header-height:calc(--spacing(14))] flex min-h-screen w-full">
          <SidebarProvider className="flex flex-col">
            <Suspense fallback={<DashboardHeader initialIsAdmin={false} />}>
              <CachedSiteHeader />
            </Suspense>
            <div className="flex flex-1">
              <Suspense fallback={<DashboardSidebar initialUser={null} />}>
                <CachedAppSidebar />
              </Suspense>
              <SidebarInset className="bg-background overflow-hidden relative">
                <WorkspaceLoader />
                <ImpersonationBanner />
                <div className="flex flex-1 flex-col gap-6 p-4 md:p-6 overflow-y-auto h-full scrollbar-hide">
                  <KeyboardShortcutsProvider>
                    {children}
                  </KeyboardShortcutsProvider>
                </div>
              </SidebarInset>
            </div>
            <SiteFooter />
          </SidebarProvider>
        </div>
      </NotificationsProvider>
    </NuqsAdapter>
  )
}
