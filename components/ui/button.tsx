import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-none hover:bg-navy-hover active:scale-[0.98]",
        destructive:
          "bg-destructive text-primary-foreground shadow-none hover:opacity-90",
        outline:
          "border border-sj-line-2 bg-white text-sj-ink shadow-none hover:border-sj-ink hover:bg-white",
        secondary:
          "border border-sj-line bg-white text-secondary-foreground shadow-none hover:border-sj-lav-line hover:bg-sj-lav-2",
        action:
          "border border-sj-line-2 bg-white text-sj-ink shadow-none transition-all hover:border-sj-ink active:scale-[0.98]",
        ghost: "text-sj-ink hover:bg-sj-lav-2",
        link: "text-sj-violet-deep underline-offset-4 hover:underline",
        gradient:
          "bg-sj-violet text-white shadow-none hover:bg-sj-violet-deep active:scale-[0.98] transition-all duration-300",
      },
      size: {
        default: "h-9 px-4 py-1.5 text-sm",
        sm: "h-8 px-3 text-xs",
        lg: "h-11 px-6 text-[0.9375rem] font-semibold",
        icon: "h-9 w-9 p-0",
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
  /** Shows a spinner and disables the button while work is in progress. */
  loading?: boolean
  /** Optional label shown instead of children while loading. */
  loadingText?: React.ReactNode
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      asChild = false,
      loading = false,
      loadingText,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    const Comp = asChild ? Slot : "button"
    const isDisabled = disabled || loading

    return (
      <Comp
        className={cn(buttonVariants({ variant, size }), className)}
        ref={ref}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        data-loading={loading || undefined}
        {...props}
      >
        {asChild ? (
          children
        ) : loading ? (
          <>
            <Loader2 className="animate-spin" aria-hidden />
            {loadingText ?? null}
          </>
        ) : (
          children
        )}
      </Comp>
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
