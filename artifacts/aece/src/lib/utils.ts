import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getDecisionColors(decision: string | null | undefined) {
  switch (decision) {
    case "APPROVED":
      return {
        text: "text-emerald-600 dark:text-emerald-400",
        bg: "bg-emerald-500/10",
        border: "border-emerald-500/30",
        shadow: "",
        hex: "#10b981",
      };
    case "CONDITIONAL":
      return {
        text: "text-cyan-600 dark:text-cyan-400",
        bg: "bg-cyan-500/10",
        border: "border-cyan-500/30",
        shadow: "",
        hex: "#06b6d4",
      };
    case "FLAGGED":
      return {
        text: "text-amber-600 dark:text-amber-400",
        bg: "bg-amber-500/10",
        border: "border-amber-500/30",
        shadow: "",
        hex: "#f59e0b",
      };
    case "BLOCKED":
      return {
        text: "text-red-600 dark:text-red-400",
        bg: "bg-red-500/10",
        border: "border-red-500/30",
        shadow: "",
        hex: "#ef4444",
      };
    default:
      return {
        text: "text-muted-foreground",
        bg: "bg-muted/50",
        border: "border-border",
        shadow: "",
        hex: "#64748b",
      };
  }
}
