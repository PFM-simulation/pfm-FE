'use client';

import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"
import { WorkbenchSettingsContext } from '@/components/simulation/workbench/useWorkbenchSettings';

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline:
          "border border-input bg-transparent hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        // --- ⬇️ 반응형 사이즈 추가 ⬇️ ---
        default: "h-9 px-4 py-2 md:h-10", // 모바일 기본(h-9), md 이상에선 h-10
        sm: "h-8 rounded-md px-3 md:h-9", // 모바일 기본(h-8), md 이상에선 h-9
        lg: "h-10 rounded-md px-8 md:h-11",
        icon: "h-9 w-9 md:h-10 md:w-10", // 아이콘 버튼도 반응형으로
        // --- ⬆️ 반응형 사이즈 추가 ⬆️ ---
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, title, asChild = false, ...props }, ref) => {
    const hasSimulationPreferences = React.useContext(WorkbenchSettingsContext) !== null;
    const Comp = asChild ? Slot : "button"
    // 전역 터치 영역(::after)이 컨텍스트 밖에서도 각 버튼을 기준으로 배치되게 한다.
    return (
      <Comp
        className={cn(buttonVariants({ variant, size }), 'relative', className, 'ui-button')}
        data-ui-size={size ?? 'default'}
        title={hasSimulationPreferences ? undefined : title}
        data-ui-tooltip={hasSimulationPreferences ? title : undefined}
        aria-label={props['aria-label'] ?? (size === 'icon' ? title : undefined)}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
