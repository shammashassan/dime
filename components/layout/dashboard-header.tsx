"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import Link from "next/link"
import { Home } from "lucide-react"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"
import { ModeToggle } from "@/components/layout/mode-toggle"
import { SearchCommand } from "@/components/layout/search-command"
import { NotificationMenu } from "@/components/notifications/notification-menu"
import { AppButton as Button } from "@/components/shared/app-button"
import { Kbd } from "@/components/ui/kbd"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"

const PAGE_LABELS: Record<string, string> = {
  "": "Overview",
  "transactions": "Transactions",
  "wallets": "Wallets",
  "budgets": "Budgets",
  "goals": "Savings Goals",
  "recurring": "Recurring",
  "reports": "Reports",
  "categories": "Categories",
  "planner": "Financial Planner",
  "settings": "Settings",
  "search": "Advanced Search",
  "admin": "Admin",
  "users": "User Management",
}

function HeaderBreadcrumb() {
  const pathname = usePathname()
  const segments = pathname.split("/").filter(Boolean)
  const lastSegment = segments[segments.length - 1] || ""
  const pageLabel =
    PAGE_LABELS[lastSegment] ??
    (lastSegment.charAt(0).toUpperCase() + lastSegment.slice(1))
  const isHome = pathname === "/dashboard"

  if (isHome) return null

  return (
    <>
      <BreadcrumbSeparator />
      <BreadcrumbItem>
        <BreadcrumbPage className="text-foreground font-medium">
          {pageLabel}
        </BreadcrumbPage>
      </BreadcrumbItem>
    </>
  )
}

export function DashboardHeader({ initialIsAdmin }: { initialIsAdmin?: boolean }) {
  return (
    <header className="sticky top-0 z-50 flex h-(--header-height) shrink-0 items-center gap-2 border-b bg-background/80 backdrop-blur-md transition-all ease-linear">
      <div className="flex w-full items-center justify-between gap-2 px-4 lg:gap-4 lg:px-6">
        {/* Left: trigger + breadcrumb */}
        <div className="flex items-center gap-2">
          <SidebarTrigger className="-ml-1" />
          <Separator
            orientation="vertical"
            className="mx-2 hidden lg:block"
          />
          <Breadcrumb className="hidden md:block">
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink render={<Link
                    href="/dashboard"
                    className="flex items-center gap-1.5 text-muted-foreground/60 transition-colors hover:text-foreground"
                  >
                    <Home className="size-4" />
                    Dime
                  </Link>} />
              </BreadcrumbItem>
              <React.Suspense fallback={null}>
                <HeaderBreadcrumb />
              </React.Suspense>
            </BreadcrumbList>
          </Breadcrumb>
        </div>

        {/* Right: actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <SearchCommand initialIsAdmin={initialIsAdmin} />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => window.dispatchEvent(new CustomEvent("dime:open-shortcuts-help"))}
            className="h-8 px-2 rounded-xl text-muted-foreground hover:text-foreground hidden sm:inline-flex items-center gap-1 cursor-pointer"
            title="Keyboard shortcuts (?)"
          >
            <Kbd className="text-[10px] font-mono px-1 py-0.5 shadow-none border-border/60">?</Kbd>
          </Button>
          <NotificationMenu />
          <ModeToggle />
        </div>
      </div>
    </header>
  )
}
