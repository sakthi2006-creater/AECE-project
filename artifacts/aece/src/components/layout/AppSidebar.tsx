import { Link, useLocation } from "wouter";
import { Building2, PanelLeftClose, PanelLeftOpen, ShieldCheck, X } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { NAV_GROUPS, NAV_ITEMS } from "@/lib/navigation";
import { useAuth } from "@/lib/auth/AuthContext";
import { cn } from "@/lib/utils";

interface AppSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  wsConnected: boolean;
}

export function AppSidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  wsConnected,
}: AppSidebarProps) {
  const [location] = useLocation();
  const { workspaces, activeWorkspaceId, switchWorkspace } = useAuth();

  const isRouteActive = (href: string) => {
    if (href === "/") return location === "/";
    if (href === "/cognition" && location === "/scenario") return true;
    return location === href || location.startsWith(`${href}/`);
  };

  const renderLink = (item: (typeof NAV_ITEMS)[number], isCompact: boolean) => {
    const active = isRouteActive(item.href);
    const linkNode = (
      <Link
        key={item.href}
        href={item.href}
        onClick={onCloseMobile}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex items-center gap-3 rounded-lg text-[13px] font-medium transition-colors",
          isCompact ? "justify-center p-2.5" : "px-3 py-2",
          active
            ? "bg-primary/14 text-primary border border-primary/30"
            : "text-muted-foreground hover:text-foreground hover:bg-muted/60 border border-transparent",
        )}
      >
        <item.icon className="w-4 h-4 shrink-0" aria-hidden="true" />
        {!isCompact && <span className="truncate">{item.label}</span>}
      </Link>
    );

    if (isCompact) {
      return (
        <Tooltip key={item.href} delayDuration={150}>
          <TooltipTrigger asChild>{linkNode}</TooltipTrigger>
          <TooltipContent
            side="right"
            className="text-xs bg-popover text-popover-foreground border border-border shadow-md"
          >
            <div className="font-medium text-foreground">{item.label}</div>
            <div className="text-muted-foreground">{item.shortDescription}</div>
          </TooltipContent>
        </Tooltip>
      );
    }

    return linkNode;
  };

  const sidebarBody = (isCompact: boolean, isMobile = false) => (
    <div className="flex flex-col h-full bg-card border-r border-border select-none">
      {/* Brand Header */}
      <div
        className={cn(
          "h-16 px-4 flex items-center border-b border-border shrink-0",
          isCompact ? "justify-center" : "justify-between",
        )}
      >
        <Link href="/" onClick={onCloseMobile} className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center text-primary shrink-0">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          </div>
          {!isCompact && (
            <div className="min-w-0">
              <div className="text-sm font-display font-bold tracking-tight text-foreground leading-none">
                AECE 2.0
              </div>
              <div className="text-[11px] text-muted-foreground truncate mt-1">
                Ethical Intelligence
              </div>
            </div>
          )}
        </Link>

        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          !isCompact && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )
        )}
      </div>

      {/* Sidebar Workspace Selector */}
      {!isCompact && workspaces.length > 0 && (
        <div className="px-3 pt-3 pb-1">
          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-muted/40 border border-border">
            <Building2 className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
            <select
              aria-label="Workspace selector"
              value={activeWorkspaceId ?? workspaces[0]?.id}
              onChange={(e) => void switchWorkspace(Number(e.target.value))}
              className="w-full bg-transparent text-xs font-medium text-foreground focus:outline-none truncate"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id} className="bg-popover text-popover-foreground">
                  {ws.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {isCompact && !isMobile && (
        <div className="px-2 pt-3 flex justify-center">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Groups */}
      <nav aria-label="Primary Navigation" className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {NAV_GROUPS.map((group) => {
          const items = NAV_ITEMS.filter((item) => item.group === group);
          return (
            <div key={group} className="space-y-1">
              {!isCompact && (
                <div className="px-3 pb-0.5 text-[10px] font-mono font-semibold uppercase tracking-wider text-muted-foreground/75">
                  {group}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map((item) => renderLink(item, isCompact))}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Live Stream Status Footer */}
      <div className="p-3 border-t border-border shrink-0">
        <div
          className={cn(
            "flex items-center gap-2.5 rounded-lg bg-muted/40 border border-border/80 px-3 py-2",
            isCompact && "justify-center px-2",
          )}
          title={wsConnected ? "WebSocket event stream connected" : "WebSocket stream disconnected"}
        >
          <span
            className={cn(
              "w-2 h-2 rounded-full shrink-0",
              wsConnected ? "bg-emerald-500" : "bg-amber-500",
            )}
            aria-hidden="true"
          />
          {!isCompact && (
            <div className="min-w-0">
              <div className="text-xs font-medium text-foreground leading-none">
                {wsConnected ? "Live Stream Active" : "Stream Reconnecting"}
              </div>
              <div className="text-[11px] font-mono text-muted-foreground mt-1 truncate">
                Local-First Engine
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={cn(
          "hidden lg:block shrink-0 h-screen sticky top-0 transition-[width] duration-200",
          collapsed ? "w-[68px]" : "w-64",
        )}
      >
        {sidebarBody(collapsed, false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-xl">
            {sidebarBody(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}
