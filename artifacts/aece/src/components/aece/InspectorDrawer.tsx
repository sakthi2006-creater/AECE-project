import type { ReactNode } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export function InspectorDrawer({
  open,
  onOpenChange,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-xl bg-card border-l border-border text-foreground overflow-y-auto"
      >
        <SheetHeader className="pb-4 border-b border-border">
          <SheetTitle className="font-display text-lg text-foreground">{title}</SheetTitle>
          {subtitle && (
            <SheetDescription className="text-xs font-mono text-muted-foreground">
              {subtitle}
            </SheetDescription>
          )}
        </SheetHeader>
        <div className="py-5 space-y-5">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
