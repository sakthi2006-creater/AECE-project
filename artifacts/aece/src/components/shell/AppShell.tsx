import { useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useTheme } from "next-themes";
import { motion } from "framer-motion";
import {
  Bell,
  Building2,
  ChevronDown,
  ChevronRight,
  Command as CommandIcon,
  Cpu,
  Database,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useV1Analyses, useV1Decisions, useV1SystemStatus } from "@/lib/api/hooks";
import { useAuth } from "@/lib/auth/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { NAV_GROUPS, NAV_ITEMS, resolveRouteMeta } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { CommandPalette } from "./CommandPalette";
import { WorkspaceOnboarding } from "./WorkspaceOnboarding";

export function AppShell({ children }: { children: ReactNode }) {
  const [location, setLocation] = useLocation();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const { user, workspaces, activeWorkspaceId, switchWorkspace, logout } = useAuth();
  const statusQuery = useV1SystemStatus();
  const decisionsQuery = useV1Decisions({ limit: 50 });
  const analysesQuery = useV1Analyses({ limit: 50 });

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const routeMeta = useMemo(() => resolveRouteMeta(location), [location]);

  const attentionDecisions = useMemo(() => {
    const list = decisionsQuery.data?.decisions ?? [];
    return list
      .filter((d) => !d.isOverridden && (d.decision === "FLAGGED" || d.decision === "BLOCKED"))
      .slice(0, 5);
  }, [decisionsQuery.data]);

  const attentionAnalyses = useMemo(() => {
    const list = analysesQuery.data?.analyses ?? [];
    return list
      .filter((a) => a.requiresHumanReview && (a.reviewStatus ?? "PENDING") === "PENDING")
      .slice(0, 5);
  }, [analysesQuery.data]);

  const totalAttentionCount = attentionDecisions.length + attentionAnalyses.length;

  const handleSwitchWorkspace = async (wsId: number) => {
    try {
      await switchWorkspace(wsId);
      toast({ title: "Active workspace switched" });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Workspace switch failed",
        description: err instanceof Error ? err.message : "Unable to switch workspace.",
      });
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Sign out failed",
        description: err instanceof Error ? err.message : "Unable to sign out cleanly.",
      });
    }
  };

  const status = statusQuery.data;

  const renderSidebarBody = (isMobile = false) => (
    <div className="flex flex-col h-full bg-[#080C18]/95 backdrop-blur-xl border-r border-white/10 select-none">
      {/* Brand Header */}
      <div className="h-12 px-3 flex items-center justify-between border-b border-white/10 shrink-0">
        <Link
          href="/"
          onClick={() => isMobile && setMobileOpen(false)}
          className="flex items-center gap-2.5 min-w-0"
        >
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500/30 via-cyan-500/25 to-violet-500/30 border border-cyan-400/45 flex items-center justify-center shrink-0 shadow-[0_0_20px_-4px_rgba(34,211,238,0.6)]">
            <span className="font-mono text-xs font-bold text-white">Æ</span>
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 leading-tight">
              <span className="font-display text-sm font-bold tracking-tight text-white block">
                AECE <span className="text-cyan-400">2.0</span>
              </span>
              <span className="text-[10px] font-mono text-slate-400 block truncate">
                Research OS
              </span>
            </div>
          )}
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-md text-slate-400 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/5"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Workspace Switcher */}
      {(!collapsed || isMobile) && activeWs && (
        <div className="p-2.5 border-b border-white/10">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/10 text-left transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Building2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">{activeWs.name}</p>
                    <p className="text-[10px] font-mono text-cyan-400/80 uppercase">
                      {activeWs.role}
                    </p>
                  </div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuLabel className="text-[11px] font-mono uppercase text-muted-foreground">
                Switch Workspace
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {workspaces.map((ws) => (
                <DropdownMenuItem
                  key={ws.id}
                  onClick={() => void handleSwitchWorkspace(ws.id)}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="truncate">{ws.name}</span>
                  <span className="font-mono text-[10px] text-muted-foreground uppercase">
                    {ws.role}
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-4" aria-label="Primary">
        {NAV_GROUPS.map((group) => {
          const items = NAV_ITEMS.filter((i) => i.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group} className="space-y-1">
              {(!collapsed || isMobile) && (
                <p className="px-2.5 text-[10px] font-mono uppercase tracking-[0.12em] text-slate-500">
                  {group}
                </p>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    location === item.href ||
                    (item.href === "/systems" && location.startsWith("/systems/")) ||
                    (item.href === "/cognition" && location === "/scenario");
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => isMobile && setMobileOpen(false)}
                      title={collapsed && !isMobile ? item.label : undefined}
                      className={cn(
                        "relative flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors border",
                        active
                          ? `text-white ${item.accentBgClass}`
                          : "text-slate-400 hover:text-white hover:bg-white/[0.04] border-transparent",
                        collapsed && !isMobile && "justify-center px-0 py-2",
                      )}
                    >
                      {active && !collapsed && (
                        <motion.span
                          layoutId={isMobile ? "aece-nav-pill-mobile" : "aece-nav-pill"}
                          className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-cyan-400"
                          transition={{ type: "spring", stiffness: 380, damping: 32 }}
                        />
                      )}
                      <Icon
                        className={cn(
                          "w-4 h-4 shrink-0 transition-colors",
                          active ? item.accentTextClass : "text-slate-400",
                        )}
                      />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Live Engine Diagnostics Footer */}
      {(!collapsed || isMobile) && (
        <div className="p-3 border-t border-white/10 space-y-1.5 text-[10px] font-mono text-slate-400">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="w-3 h-3 text-cyan-400" />
              {status?.aiProvider.available ? "Ollama Active" : "Rule Engine"}
            </span>
            <span
              className={cn(
                "w-2 h-2 rounded-full",
                status?.aiProvider.available ? "bg-emerald-400" : "bg-amber-400",
              )}
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5">
              <Database className="w-3 h-3 text-blue-400" />
              SQLite {status?.database.integrityOk ? "Verified" : "Check"}
            </span>
            <span className="text-slate-500">v2.0</span>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#060913] text-foreground">
      <WorkspaceOnboarding />
      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />

      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:block shrink-0 transition-[width] duration-200 sticky top-0 h-screen z-30",
          collapsed ? "w-16" : "w-62",
        )}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{renderSidebarBody(true)}</div>
          <div
            className="flex-1 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col relative">
        <div className="absolute inset-0 aece-aurora-bg opacity-55 pointer-events-none" />
        <div className="absolute inset-0 aece-grid-bg opacity-25 pointer-events-none" />

        {/* Top Utility Bar */}
        <header className="h-12 px-4 lg:px-6 border-b border-white/10 bg-[#080C18]/80 backdrop-blur-xl sticky top-0 z-20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-white"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Breadcrumbs */}
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs truncate">
              {routeMeta.breadcrumbs.map((crumb, idx) => (
                <span key={crumb.label} className="inline-flex items-center gap-1.5 truncate">
                  {crumb.href ? (
                    <Link
                      href={crumb.href}
                      className="text-slate-400 hover:text-white transition-colors"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="font-medium text-white truncate">{crumb.label}</span>
                  )}
                  {idx < routeMeta.breadcrumbs.length - 1 && (
                    <ChevronRight className="w-3 h-3 text-slate-600 shrink-0" />
                  )}
                </span>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {/* Live Health Pill */}
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/10 text-[10px] font-mono text-slate-300">
              <span
                className={cn(
                  "w-1.5 h-1.5 rounded-full",
                  statusQuery.isError
                    ? "bg-red-400"
                    : status?.aiProvider.available
                      ? "bg-emerald-400"
                      : "bg-amber-400",
                )}
              />
              {statusQuery.isError
                ? "API UNREACHABLE"
                : statusQuery.isLoading
                  ? "CHECKING API..."
                  : status?.aiProvider.available
                    ? "API ONLINE · OLLAMA"
                    : "API ONLINE · RULE ENGINE"}
            </span>

            {/* Command Palette Trigger */}
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Open command palette"
              className="sm:hidden inline-flex items-center justify-center h-8 w-8 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-cyan-400" />
            </button>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 h-8 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs text-slate-300 transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-cyan-400" />
              <span>Command</span>
              <kbd className="inline-flex items-center gap-0.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/40 border border-white/10 text-slate-400">
                <CommandIcon className="w-2.5 h-2.5" />K
              </kbd>
            </button>

            {/* Notifications */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 relative"
                  aria-label="Governance notifications"
                >
                  <Bell className="w-4 h-4" />
                  {totalAttentionCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-amber-400" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-76">
                <DropdownMenuLabel className="text-xs font-mono uppercase text-muted-foreground">
                  Pending Governance Review ({totalAttentionCount})
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {totalAttentionCount === 0 ? (
                  <div className="p-3 text-xs text-muted-foreground">
                    No flagged analyses or decisions awaiting review.
                  </div>
                ) : (
                  <>
                    {attentionAnalyses.map((a) => (
                      <DropdownMenuItem
                        key={`anl-${a.id}`}
                        onClick={() => setLocation(`/governance?analysisId=${a.id}`)}
                        className="flex flex-col items-start gap-0.5 text-xs"
                      >
                        <span className="font-mono text-[10px] text-cyan-400">
                          ANL-{a.id} · {a.verdict}
                        </span>
                        <span className="line-clamp-1 text-foreground">{a.title}</span>
                      </DropdownMenuItem>
                    ))}
                    {attentionDecisions.map((d) => (
                      <DropdownMenuItem
                        key={`dec-${d.id}`}
                        onClick={() => setLocation(`/governance?decisionId=${d.id}`)}
                        className="flex flex-col items-start gap-0.5 text-xs"
                      >
                        <span className="font-mono text-[10px] text-amber-400">
                          DEC-{d.id} · {d.decision}
                        </span>
                        <span className="line-clamp-1 text-foreground">{d.scenario}</span>
                      </DropdownMenuItem>
                    ))}
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Theme Toggle */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Toggle theme"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </Button>

            {/* User Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-2 h-8 pl-2 pr-2.5 rounded-lg hover:bg-white/[0.06] border border-transparent hover:border-white/10 text-xs transition-colors"
                >
                  <span className="w-5 h-5 rounded-full bg-gradient-to-br from-cyan-500/30 to-violet-500/30 border border-cyan-400/40 text-cyan-200 font-mono text-[11px] font-semibold flex items-center justify-center">
                    {user?.displayName?.slice(0, 1).toUpperCase() ?? "A"}
                  </span>
                  <span className="hidden md:inline font-medium text-white max-w-28 truncate">
                    {user?.displayName ?? "Researcher"}
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel className="text-xs">
                  <p className="font-medium text-foreground truncate">{user?.displayName}</p>
                  <p className="text-[11px] font-mono text-muted-foreground truncate">
                    {user?.email}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setLocation("/settings")} className="text-xs">
                  Workspace Settings
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => window.dispatchEvent(new CustomEvent("aece:open-onboarding"))}
                  className="text-xs"
                >
                  Reopen Orientation Guide
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => void handleLogout()}
                  className="text-xs text-destructive"
                >
                  <LogOut className="w-3.5 h-3.5 mr-2" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="relative z-10 flex-1 p-4 sm:p-6 lg:p-8 max-w-[1460px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
