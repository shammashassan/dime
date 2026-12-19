import * as React from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type AppButtonProps = React.ComponentProps<typeof Button>

/**
 * Shared Button wrapper around the pristine components/ui/button.tsx primitive.
 * Keeps components/ui/* strictly read-only while allowing custom styling via className.
 */
export function AppButton({ className, ...props }: AppButtonProps) {
  return <Button className={cn(className)} {...props} />
}
