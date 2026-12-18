import { forwardRef, type HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

interface CyberCardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "primary" | "destructive" | "ghost";
  glow?: boolean;
}

/**
 * @deprecated Legacy compatibility wrapper. Prefer `.aece-surface` cards from `@/components/ds`.
 */
export const CyberCard = forwardRef<HTMLDivElement, CyberCardProps>(
  ({ className, variant = "default", glow: _glow, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          "aece-surface p-6",
          variant === "primary" && "border-primary/30 bg-primary/5",
          variant === "destructive" && "border-destructive/40 bg-destructive/5",
          variant === "ghost" && "border-transparent bg-card/40 shadow-none",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    );
  },
);
CyberCard.displayName = "CyberCard";
