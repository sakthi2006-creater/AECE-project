import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { v1Api } from "./client";
import type { CreateAnalysisPayload, DecisionVerdict } from "./types";

export const v1QueryKeys = {
  all: ["v1"] as const,
  readiness: () => [...v1QueryKeys.all, "health", "ready"] as const,
  aiStatus: () => [...v1QueryKeys.all, "health", "ai"] as const,
  systemStatus: () => [...v1QueryKeys.all, "system", "status"] as const,
  analyses: (params?: { limit?: number; offset?: number }) =>
    [...v1QueryKeys.all, "analyses", params ?? {}] as const,
  analysis: (id: number) => [...v1QueryKeys.all, "analyses", id] as const,
  decisions: (params?: { limit?: number; offset?: number; decision?: DecisionVerdict }) =>
    [...v1QueryKeys.all, "decisions", params ?? {}] as const,
  decision: (id: number) => [...v1QueryKeys.all, "decisions", id] as const,
  weights: () => [...v1QueryKeys.all, "weights"] as const,
};

export function useV1SystemStatus() {
  return useQuery({
    queryKey: v1QueryKeys.systemStatus(),
    queryFn: () => v1Api.getSystemStatus(),
  });
}

export function useV1Readiness() {
  return useQuery({
    queryKey: v1QueryKeys.readiness(),
    queryFn: () => v1Api.getReadiness(),
  });
}

export function useV1Decisions(params?: {
  limit?: number;
  offset?: number;
  decision?: DecisionVerdict;
}) {
  return useQuery({
    queryKey: v1QueryKeys.decisions(params),
    queryFn: () => v1Api.listDecisions(params),
  });
}

export function useV1Analyses(params?: { limit?: number; offset?: number }) {
  return useQuery({
    queryKey: v1QueryKeys.analyses(params),
    queryFn: () => v1Api.listAnalyses(params),
  });
}

export function useCreateV1Analysis() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateAnalysisPayload) => v1Api.createAnalysis(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: v1QueryKeys.all });
    },
  });
}
