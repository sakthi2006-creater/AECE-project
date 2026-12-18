import type { ReactNode } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export function SlideDrawer({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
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
          {description && (
            <SheetDescription className="text-xs font-mono text-muted-foreground">
              {description}
            </SheetDescription>
          )}
        </SheetHeader>
        <div className="py-5 space-y-5">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
