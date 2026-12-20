import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground hover:bg-primary/80",
        secondary:
          "border-transparent bg-sj-lav text-sj-violet-deep hover:bg-sj-lav",
        destructive:
          "border-transparent bg-sj-red-bg text-sj-red hover:bg-sj-red-bg",
        outline: "border-sj-line bg-sj-stone text-sj-ink-2",
        success:
          "border-transparent bg-sj-green-bg text-sj-green",
        warning:
          "border-transparent bg-sj-amber-bg text-sj-amber",
        skill:
          "border-transparent bg-sj-stone text-sj-ink hover:bg-sj-line",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
