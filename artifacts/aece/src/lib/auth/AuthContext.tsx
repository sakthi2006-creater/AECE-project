import { createContext, useContext, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { v1Api } from "@/lib/api/client";
import type { AuthUser, WorkspaceSummary } from "@/lib/api/types";

interface AuthContextValue {
  isLoading: boolean;
  error: unknown;
  authenticated: boolean;
  setupRequired: boolean;
  user: AuthUser | null;
  activeWorkspaceId: number | null;
  workspaces: WorkspaceSummary[];
  setupOwner: (input: {
    email: string;
    displayName: string;
    password: string;
    workspaceName?: string;
  }) => Promise<void>;
  register: (input: {
    email: string;
    displayName: string;
    password: string;
    workspaceName?: string;
  }) => Promise<void>;
  login: (input: { email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  switchWorkspace: (workspaceId: number) => Promise<void>;
  refreshAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AUTH_QUERY_KEY = ["v1", "auth", "me"] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const meQuery = useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: () => v1Api.getAuthMe(),
    retry: 1,
  });

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
    await queryClient.invalidateQueries({ queryKey: ["v1"] });
  };

  const setupMutation = useMutation({
    mutationFn: v1Api.setupOwner,
    onSuccess: invalidateAll,
  });

  const registerMutation = useMutation({
    mutationFn: v1Api.register,
    onSuccess: invalidateAll,
  });

  const loginMutation = useMutation({
    mutationFn: v1Api.login,
    onSuccess: invalidateAll,
  });

  const logoutMutation = useMutation({
    mutationFn: v1Api.logout,
    onSuccess: async () => {
      queryClient.removeQueries({
        predicate: (q) =>
          q.queryKey[0] === "v1" && q.queryKey[1] !== "auth" && q.queryKey[1] !== "health",
      });
      await queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
    },
  });

  const switchMutation = useMutation({
    mutationFn: v1Api.switchWorkspace,
    onSuccess: invalidateAll,
  });

  const data = meQuery.data;

  return (
    <AuthContext.Provider
      value={{
        isLoading: meQuery.isLoading,
        error: meQuery.error,
        authenticated: Boolean(data?.authenticated),
        setupRequired: Boolean(data?.setupRequired),
        user: data?.user ?? null,
        activeWorkspaceId: data?.activeWorkspaceId ?? null,
        workspaces: data?.workspaces ?? [],
        setupOwner: async (input) => {
          await setupMutation.mutateAsync(input);
        },
        register: async (input) => {
          await registerMutation.mutateAsync(input);
        },
        login: async (input) => {
          await loginMutation.mutateAsync(input);
        },
        logout: async () => {
          await queryClient.cancelQueries({ queryKey: ["v1"] });
          await logoutMutation.mutateAsync();
          queryClient.removeQueries({
            predicate: (q) =>
              q.queryKey[0] === "v1" && q.queryKey[1] !== "auth" && q.queryKey[1] !== "health",
          });
        },
        switchWorkspace: async (workspaceId) => {
          await queryClient.cancelQueries({ queryKey: ["v1"] });
          await switchMutation.mutateAsync(workspaceId);
        },
        refreshAuth: async () => {
          await meQuery.refetch();
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider.");
  }
  return ctx;
}
