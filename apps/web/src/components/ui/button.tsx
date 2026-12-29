import type * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

/** Also for plain links in .astro files that should look like a button. */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-full py-3 text-center transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        /** The one next step of a screen. */
        default: "bg-primary font-semibold text-primary-foreground hover:bg-primary/90",
        /** The one next step, on the primary blue. */
        inverse: "bg-white font-semibold text-primary hover:bg-secondary",
        secondary: "bg-secondary font-semibold text-secondary-foreground hover:bg-secondary/80",
        outline: "border border-input bg-background font-medium hover:bg-secondary",
        ghost: "font-medium hover:bg-secondary",
      },
      size: {
        default: "min-h-14 px-8 text-lg",
        /** Starts something: the button a whole page leads to. */
        lg: "min-h-16 px-10 text-xl",
        /** As tall as the default, so they can share a row, with smaller text for the action that matters less. */
        quiet: "min-h-14 px-6 text-base",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
