import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Command } from "cmdk";
import { ArrowRight, Moon, Search, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { NAV_ITEMS } from "@/lib/navigation";

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [, setLocation] = useLocation();
  const { setTheme } = useTheme();
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const navigate = (href: string) => {
    setLocation(href);
    onOpenChange(false);
    setQuery("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 overflow-hidden max-w-lg bg-card border-border shadow-2xl">
        <DialogTitle className="sr-only">Command Palette</DialogTitle>
        <DialogDescription className="sr-only">
          Jump to any AECE module or switch theme preferences.
        </DialogDescription>
        <Command className="w-full bg-transparent text-foreground">
          <div className="flex items-center gap-2.5 px-3.5 py-3 border-b border-border">
            <Search className="w-4 h-4 text-muted-foreground shrink-0" />
            <Command.Input
              value={query}
              onValueChange={setQuery}
              placeholder="Jump to module, intelligence lab, or action..."
              className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted border border-border text-muted-foreground">
              ESC
            </kbd>
          </div>
          <Command.List className="max-h-80 overflow-y-auto p-2 space-y-1">
            <Command.Empty className="py-8 text-center text-xs text-muted-foreground">
              No matching modules or commands.
            </Command.Empty>
            <Command.Group heading="Navigation" className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-2 py-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <Command.Item
                    key={item.href}
                    value={`${item.label} ${item.group} ${item.shortDescription}`}
                    onSelect={() => navigate(item.href)}
                    className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-xs text-foreground cursor-pointer aria-selected:bg-primary/15 aria-selected:text-primary"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0">
                        <p className="font-medium truncate">{item.label}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {item.shortDescription}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
                  </Command.Item>
                );
              })}
            </Command.Group>
            <Command.Group heading="Workspace Preferences" className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-2 py-1">
              <Command.Item
                value="Switch to Dark Research Theme"
                onSelect={() => {
                  setTheme("dark");
                  onOpenChange(false);
                }}
                className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-foreground cursor-pointer aria-selected:bg-primary/15"
              >
                <Moon className="w-4 h-4 text-muted-foreground" />
                <span>Switch to Dark Research Theme</span>
              </Command.Item>
              <Command.Item
                value="Switch to Light Workspace Theme"
                onSelect={() => {
                  setTheme("light");
                  onOpenChange(false);
                }}
                className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-foreground cursor-pointer aria-selected:bg-primary/15"
              >
                <Sun className="w-4 h-4 text-muted-foreground" />
                <span>Switch to Light Workspace Theme</span>
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
