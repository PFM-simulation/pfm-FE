import * as React from "react"
import * as ProgressPrimitive from "@radix-ui/react-progress"

import { useApplyCssVariables } from "@/hooks/useCssVariables"
import { cn } from "@/lib/utils"
import styles from "./progress.module.css"

function clampProgressValue(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, value))
}

const Progress = React.forwardRef<
  React.ElementRef<typeof ProgressPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root>
>(({ className, value, ...props }, ref) => {
  const clampedValue = clampProgressValue(value)
  const indicatorRef = React.useRef<React.ElementRef<typeof ProgressPrimitive.Indicator> | null>(null)
  const progressVariables = React.useMemo(
    () => ({
      "--progress-offset": `-${100 - clampedValue}%`,
    }),
    [clampedValue]
  )

  useApplyCssVariables(indicatorRef, progressVariables)

  return (
    <ProgressPrimitive.Root
      ref={ref}
      value={clampedValue}
      className={cn(
        "relative h-4 w-full overflow-hidden rounded-full bg-secondary",
        className
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        ref={indicatorRef}
        className={cn("h-full w-full flex-1 bg-primary transition-transform", styles.indicator)}
      />
    </ProgressPrimitive.Root>
  )
})
Progress.displayName = ProgressPrimitive.Root.displayName

export { Progress }
