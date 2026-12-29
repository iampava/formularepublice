import type * as React from "react"
import { cn } from "cn"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "control h-14 w-full min-w-0 px-4 text-lg selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground focus-visible:bg-background disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Input }
