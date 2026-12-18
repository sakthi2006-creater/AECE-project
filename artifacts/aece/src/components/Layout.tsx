import { useEffect, useState, type ReactNode } from "react";
import { useAppWebSocket } from "@/hooks/use-websocket";
import { useAuth } from "@/lib/auth/AuthContext";
import { AppSidebar } from "./layout/AppSidebar";
import { Topbar } from "./layout/Topbar";
import { WorkspaceOnboardingModal } from "./onboarding/WorkspaceOnboardingModal";

const SIDEBAR_STORAGE_KEY = "aece.sidebar.collapsed";

export function Layout({ children }: { children: ReactNode }) {
  const { isConnected } = useAppWebSocket();
  const { user, workspaces, activeWorkspaceId } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
    } catch {
      // ignore storage errors
    }
  }, [collapsed]);

  useEffect(() => {
    if (!user) return;
    const key = `aece.onboarding.seen.${user.id}`;
    try {
      if (!window.localStorage.getItem(key)) {
        setOnboardingOpen(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [user]);

  const handleCloseOnboarding = () => {
    setOnboardingOpen(false);
    if (user) {
      try {
        window.localStorage.setItem(`aece.onboarding.seen.${user.id}`, "true");
      } catch {
        // ignore
      }
    }
  };

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      <AppSidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        wsConnected={isConnected}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <Topbar
          onOpenMobileMenu={() => setMobileOpen(true)}
          onOpenOnboarding={() => setOnboardingOpen(true)}
          wsConnected={isConnected}
        />

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <div className="max-w-7xl mx-auto space-y-8">{children}</div>
        </main>
      </div>

      <WorkspaceOnboardingModal
        open={onboardingOpen}
        onClose={handleCloseOnboarding}
        user={user}
        workspace={activeWs}
      />
    </div>
  );
}
