"use client"

import Link from "next/link"
import { Search, PiggyBank, Target, Users, ArrowLeftRight } from "lucide-react"
import { Card, CardHeader, CardTitle, CardAction, CardContent } from "@/components/ui/card"
import { buttonVariants } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import { cn } from "cn"

export interface CommandCenterCardProps {
  className?: string
}

export function CommandCenterCard({ className }: CommandCenterCardProps = {}) {
  const handleOpenSearch = () => {
    window.dispatchEvent(new CustomEvent("open-global-search"))
  }

  return (
    <Card
      size="sm"
      className={cn(
        "flex h-full flex-col justify-between border-border/50 shadow-xs",
        className
      )}
    >
      <CardHeader>
        <CardTitle>
          <span className="flex items-center gap-2">
            <Search className="size-4 text-primary" />
            <span className="text-muted-foreground">Command Center</span>
          </span>
        </CardTitle>
        <CardAction>
          <span className="font-mono text-xs text-muted-foreground/60 tabular-nums">
            shortcuts
          </span>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-3 min-w-0">
        {/* Search trigger */}
        <button
          type="button"
          onClick={handleOpenSearch}
          aria-label="Search transactions, merchants, categories, goals... (Press ⌘K or Ctrl K)"
          className="group/search flex w-full cursor-pointer select-none items-center gap-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 transition-colors hover:border-border hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Search className="size-4 shrink-0 text-muted-foreground transition-colors group-hover/search:text-foreground" />
          <span className="flex-1 text-left text-sm text-muted-foreground">
            Search transactions, merchants, categories, goals...
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <Kbd className="hidden rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-flex">
              ⌘K
            </Kbd>
            <Kbd className="hidden rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground md:inline-flex">
              Ctrl K
            </Kbd>
          </div>
        </button>

        {/* Quick action buttons */}
        <div className="flex flex-wrap items-center gap-2 border-t border-border/40 pt-2.5">
          <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground/50">
            quick actions
          </span>
          <Link href="/budgets" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-7 gap-1.5 px-2.5 text-xs font-medium")}>
            <PiggyBank className="size-3.5" />
            New Budget
          </Link>
          <Link href="/goals" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-7 gap-1.5 px-2.5 text-xs font-medium")}>
            <Target className="size-3.5" />
            Add Goal
          </Link>
          <Link href="/shared-expenses" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-7 gap-1.5 px-2.5 text-xs font-medium")}>
            <Users className="size-3.5" />
            Settle Up
          </Link>
          <Link href="/wallets" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-7 gap-1.5 px-2.5 text-xs font-medium")}>
            <ArrowLeftRight className="size-3.5" />
            Transfer
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}
