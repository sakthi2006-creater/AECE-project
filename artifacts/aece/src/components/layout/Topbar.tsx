import { useState, useMemo } from "react";
import { useLocation } from "wouter";
import { useTheme } from "next-themes";
import {
  Bell,
  Menu,
  Moon,
  Sun,
  Building2,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  ChevronDown,
  Settings,
  Compass,
  User,
} from "lucide-react";
import { Breadcrumbs, SearchBar } from "@/components/ds";
import { NAV_ITEMS, resolveRouteMeta } from "@/lib/navigation";
import { useV1SystemStatus } from "@/lib/api/hooks";
import { useAuth } from "@/lib/auth/AuthContext";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface TopbarProps {
  onOpenMobileMenu: () => void;
  onOpenOnboarding: () => void;
  wsConnected: boolean;
}

export function Topbar({ onOpenMobileMenu, onOpenOnboarding, wsConnected }: TopbarProps) {
  const [location, navigate] = useLocation();
  const { resolvedTheme, setTheme } = useTheme();
  const { user, workspaces, activeWorkspaceId, switchWorkspace, logout } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);

  const statusQuery = useV1SystemStatus();
  const routeMeta = useMemo(() => resolveRouteMeta(location), [location]);

  const matchingNavItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return NAV_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.shortDescription.toLowerCase().includes(q),
    ).slice(0, 5);
  }, [searchQuery]);

  const pendingReviewsCount =
    (statusQuery.data?.stats.flaggedCount ?? 0) + (statusQuery.data?.stats.blockedCount ?? 0);

  const aiUnavailable = statusQuery.data ? !statusQuery.data.aiProvider.available : false;

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    if (matchingNavItems.length === 1) {
      navigate(matchingNavItems[0].href);
      setSearchOpen(false);
      return;
    }
    navigate(`/history?q=${encodeURIComponent(q)}`);
    setSearchOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 h-16 bg-background/90 backdrop-blur-md border-b border-border px-4 sm:px-6 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <div className="hidden sm:block">
            <Breadcrumbs items={routeMeta.breadcrumbs} />
          </div>
          <div className="text-sm font-display font-semibold text-foreground truncate">
            {routeMeta.title}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <form onSubmit={handleSearchSubmit} className="relative hidden md:block w-56 lg:w-64">
          <SearchBar
            value={searchQuery}
            onChange={(val: string) => {
              setSearchQuery(val);
              setSearchOpen(val.trim().length > 0);
            }}
            placeholder="Jump to lab or search..."
            ariaLabel="Search modules or decisions"
          />
          {searchOpen && searchQuery.trim().length > 0 && (
            <div className="absolute right-0 left-0 mt-1.5 rounded-xl bg-popover border border-border shadow-lg p-1.5 z-50">
              {matchingNavItems.map((item) => (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => {
                    navigate(item.href);
                    setSearchQuery("");
                    setSearchOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted flex items-center gap-2.5 text-xs"
                >
                  <item.icon className="w-3.5 h-3.5 text-primary shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium text-foreground truncate">{item.label}</div>
                    <div className="text-muted-foreground truncate">{item.shortDescription}</div>
                  </div>
                </button>
              ))}
              <button
                type="submit"
                className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted text-xs text-primary font-medium border-t border-border/60 mt-1 pt-2"
              >
                Search Decision History for &ldquo;{searchQuery.trim()}&rdquo;
              </button>
            </div>
          )}
        </form>

        {/* Active Workspace Selector */}
        {workspaces.length > 0 && (
          <div className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-muted/50 border border-border text-xs">
            <Building2 className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
            <select
              aria-label="Active workspace"
              value={activeWorkspaceId ?? workspaces[0]?.id}
              onChange={(e) => void switchWorkspace(Number(e.target.value))}
              className="bg-transparent text-foreground font-medium focus:outline-none max-w-[160px] truncate"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id} className="bg-popover text-popover-foreground">
                  {ws.name} ({ws.role})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Real System Signals Popover */}
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="System signals and pending reviews"
              className="relative p-2 rounded-lg border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            >
              <Bell className="w-4 h-4" />
              {(pendingReviewsCount > 0 || aiUnavailable) && (
                <span
                  className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500"
                  aria-hidden="true"
                />
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-3 space-y-2.5 bg-popover border-border">
            <div className="text-xs font-display font-semibold text-foreground border-b border-border pb-2">
              Live Platform Signals
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex items-start gap-2">
                {pendingReviewsCount > 0 ? (
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-medium text-foreground">
                    {pendingReviewsCount} Flagged / Blocked Decisions
                  </div>
                  <div className="text-muted-foreground">
                    Eligible for human oversight in Governance Center.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2">
                {statusQuery.data?.aiProvider.available ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-medium text-foreground">
                    AI Provider: {statusQuery.data?.aiProvider.state ?? "checking"}
                  </div>
                  <div className="text-muted-foreground">
                    {statusQuery.data?.aiProvider.reason ?? "Checking local provider status..."}
                  </div>
                </div>
              </div>
              <div className="text-[11px] font-mono text-muted-foreground pt-1 border-t border-border/60">
                WebSocket: {wsConnected ? "Connected (/ws)" : "Disconnected"}
              </div>
            </div>
          </PopoverContent>
        </Popover>

        {/* Theme Switcher */}
        <button
          type="button"
          onClick={() => setTheme(resolvedTheme === "light" ? "dark" : "light")}
          aria-label={resolvedTheme === "light" ? "Switch to dark theme" : "Switch to light theme"}
          className="p-2 rounded-lg border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
        >
          {resolvedTheme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>

        {/* User Profile Menu */}
        {user && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="User profile menu"
                className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-xs transition-colors"
              >
                <span className="w-5 h-5 rounded-full bg-primary/15 text-primary flex items-center justify-center shrink-0">
                  <User className="w-3 h-3" />
                </span>
                <span className="hidden sm:inline font-medium text-foreground max-w-[110px] truncate">
                  {user.displayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60 bg-popover border-border text-popover-foreground">
              <DropdownMenuLabel className="font-normal">
                <div className="text-xs font-semibold text-foreground">{user.displayName}</div>
                <div className="text-[11px] text-muted-foreground truncate">{user.email}</div>
                {activeWs && (
                  <div className="text-[11px] font-mono text-primary mt-1">
                    {activeWs.name} · {activeWs.role}
                  </div>
                )}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate("/settings")} className="text-xs cursor-pointer">
                <Settings className="w-3.5 h-3.5 mr-2" />
                Workspace Settings
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onOpenOnboarding} className="text-xs cursor-pointer">
                <Compass className="w-3.5 h-3.5 mr-2" />
                Workspace Welcome Guide
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => void logout()}
                className="text-xs text-destructive focus:text-destructive cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 mr-2" />
                Sign Out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </header>
  );
}
