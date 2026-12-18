import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface NeonButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "destructive" | "ghost";
  isLoading?: boolean;
}

/**
 * @deprecated Legacy compatibility wrapper. Prefer `Button` from `@/components/ui/button`.
 */
export const NeonButton = forwardRef<HTMLButtonElement, NeonButtonProps>(
  ({ className, variant = "primary", isLoading, children, disabled, ...props }, ref) => {
    const variants: Record<NonNullable<NeonButtonProps["variant"]>, string> = {
      primary: "bg-primary text-primary-foreground border-primary hover:bg-primary/90",
      secondary: "bg-secondary text-secondary-foreground border-border hover:bg-secondary/80",
      destructive: "bg-destructive text-destructive-foreground border-destructive hover:bg-destructive/90",
      ghost: "bg-transparent text-muted-foreground border-transparent hover:text-foreground hover:bg-muted",
    };

    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border transition-colors",
          variants[variant],
          (disabled || isLoading) && "opacity-50 cursor-not-allowed",
          className,
        )}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
        <span className="inline-flex items-center gap-2">{children}</span>
      </button>
    );
  },
);
NeonButton.displayName = "NeonButton";
