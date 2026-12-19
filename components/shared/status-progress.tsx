"use client"

import * as React from "react"
import { Progress } from "@/components/ui/progress"
import { cn } from "@/lib/utils"

export interface StatusProgressProps extends React.ComponentProps<typeof Progress> {
  indicatorColor?: string
  trackClassName?: string
}

/**
 * Semantic progress bar wrapper around the pristine Progress primitive.
 * Keeps components/ui/progress.tsx untouched while supporting dynamic colors.
 */
export function StatusProgress({
  indicatorColor,
  trackClassName,
  className,
  style,
  ...props
}: StatusProgressProps) {
  const mergedStyle = indicatorColor
    ? ({ ...style, "--progress-background": indicatorColor } as React.CSSProperties)
    : style

  return (
    <Progress
      style={mergedStyle}
      className={cn(
        indicatorColor && "[&_[data-slot=progress-indicator]]:bg-(--progress-background)",
        trackClassName,
        className
      )}
      {...props}
    />
  )
}
