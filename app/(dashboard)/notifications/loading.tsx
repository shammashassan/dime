import { Skeleton } from "@/components/ui/skeleton"

export function NotificationsSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-6 pb-12 animate-pulse w-full min-w-0">
      {/* Header section */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-4">
            <Skeleton className="size-12 rounded-2xl shrink-0" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-9 w-48 md:h-10 rounded-xl" />
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
          </div>
          <Skeleton className="h-5 w-80 max-w-full mt-2" />
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Skeleton className="h-8 w-36 rounded-xl" />
          <Skeleton className="size-8 rounded-xl" />
        </div>
      </div>

      {/* Controls Bar skeleton */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <Skeleton className="h-9 w-64 rounded-full" />
        <div className="flex items-center gap-2 flex-1 sm:max-w-md ml-auto">
          <Skeleton className="h-8 flex-1 rounded-4xl" />
          <Skeleton className="h-8 w-[140px] rounded-4xl" />
        </div>
      </div>

      {/* Content skeleton */}
      <div className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <Skeleton className="h-4 w-20" />
        </div>
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center justify-between p-4 rounded-2xl border border-border/40 gap-4"
          >
            <div className="flex items-center gap-3.5 flex-1">
              <Skeleton className="size-9 rounded-xl shrink-0" />
              <div className="space-y-2 flex-1">
                <div className="flex items-center gap-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-4 w-12 rounded-full" />
                </div>
                <Skeleton className="h-3 w-3/4" />
                <Skeleton className="h-2.5 w-24" />
              </div>
            </div>
            <Skeleton className="size-4" />
          </div>
        ))}
      </div>
    </div>
  )
}

export default function NotificationsLoading() {
  return <NotificationsSkeleton />
}
