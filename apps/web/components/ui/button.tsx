import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-white text-black shadow-[0_0_25px_rgba(255,255,255,0.18)] hover:bg-white/90 active:scale-[0.98]",
        emerald:
          "bg-primary text-primary-foreground shadow-[0_0_30px_rgba(16,185,129,0.3)] hover:bg-emerald-400 active:scale-[0.98]",
        outline:
          "border border-white/14 bg-white/[0.03] text-white hover:border-white/25 hover:bg-white/[0.07]",
        secondary:
          "bg-white/[0.08] text-white hover:bg-white/[0.13]",
        ghost: "text-muted-foreground hover:bg-white/[0.06] hover:text-white",
      },
      size: {
        default: "h-10 px-5",
        sm: "h-8.5 px-3.5 text-xs",
        lg: "h-12 px-7 text-sm",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
);
Button.displayName = "Button";
