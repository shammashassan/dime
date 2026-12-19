import * as React from "react"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

export type StatusBadgeProps = React.ComponentProps<typeof Badge>

/**
 * Shared Badge wrapper around the pristine components/ui/badge.tsx primitive.
 * Keeps components/ui/* strictly read-only while allowing custom styling via className.
 */
export function StatusBadge({ className, ...props }: StatusBadgeProps) {
  return <Badge className={cn(className)} {...props} />
}
