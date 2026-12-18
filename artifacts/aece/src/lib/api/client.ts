import { getApiConfig } from "./config";
import type {
  AIProviderStatus,
  AiSystemRecord,
  AnalysisDetail,
  AnalysisSummary,
  ApiErrorEnvelope,
  ApiSuccessEnvelope,
  AuditEventRecord,
  AuditIntegrityReport,
  AuthMeResponse,
  AuthUser,
  CognitionFrameworkId,
  CreateAnalysisPayload,
  DatasetRecord,
  DecisionFeedbackRecord,
  DecisionListResponse,
  DecisionRecord,
  DecisionVerdict,
  ExperimentRunResultRecord,
  ExperimentVariationSpec,
  FairnessGroupResultDto,
  FrameworkScores,
  PersistedFairnessEvaluationRecord,
  PersistedRiskRecord,
  PerspectiveRoleId,
  ProjectRecord,
  ReadinessV1,
  ResearchExperimentRecord,
  SimulationRunRecord,
  SimulationScenarioRecord,
  SimulationVariationSpec,
  SystemStatusV1,
  WorkspaceMemberRecord,
  WorkspaceReportBundle,
} from "./types";

export class V1ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  readonly details?: Record<string, unknown>;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    requestId?: string;
    details?: Record<string, unknown>;
  }) {
    super(params.message);
    this.name = "V1ApiError";
    this.status = params.status;
    this.code = params.code;
    this.requestId = params.requestId;
    this.details = params.details;
  }
}

export async function requestV1<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { apiBaseUrl, requestTimeoutMs } = getApiConfig();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${apiBaseUrl}${normalizedPath}`;

  const headers = new Headers(init.headers);
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, {
    ...init,
    credentials: "include",
    headers,
    signal: init.signal ?? AbortSignal.timeout(requestTimeoutMs),
  });

  const payload = (await response.json().catch(() => null)) as
    | ApiSuccessEnvelope<T>
    | ApiErrorEnvelope
    | null;

  if (!response.ok || !payload || !payload.ok) {
    const errPayload = payload && !payload.ok ? payload : null;
    throw new V1ApiError({
      status: response.status,
      code: errPayload?.error?.code ?? "HTTP_ERROR",
      message:
        errPayload?.error?.message ??
        `Request failed (${response.status} ${response.statusText || "Error"})`,
      requestId: errPayload?.meta?.requestId,
      details: errPayload?.error?.details,
    });
  }

  return payload.data;
}

export const v1Api = {
  getReadiness(): Promise<ReadinessV1> {
    return requestV1<ReadinessV1>("/health/ready");
  },
  getAIStatus(): Promise<AIProviderStatus> {
    return requestV1<AIProviderStatus>("/health/ai");
  },
  getSystemStatus(): Promise<SystemStatusV1> {
    return requestV1<SystemStatusV1>("/system/status");
  },
  getAuthMe(): Promise<AuthMeResponse> {
    return requestV1<AuthMeResponse>("/auth/me");
  },
  setupOwner(body: {
    email: string;
    displayName: string;
    password: string;
    workspaceName?: string;
  }): Promise<{ user: AuthUser; activeWorkspaceId: number }> {
    return requestV1("/auth/setup", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  register(body: {
    email: string;
    displayName: string;
    password: string;
    workspaceName?: string;
  }): Promise<{ user: AuthUser; activeWorkspaceId: number }> {
    return requestV1("/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  login(body: {
    email: string;
    password: string;
  }): Promise<{ user: AuthUser; activeWorkspaceId: number | null }> {
    return requestV1("/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  logout(): Promise<{ loggedOut: boolean }> {
    return requestV1("/auth/logout", { method: "POST" });
  },
  switchWorkspace(workspaceId: number): Promise<{ activeWorkspaceId: number; role: string }> {
    return requestV1("/auth/switch-workspace", {
      method: "POST",
      body: JSON.stringify({ workspaceId }),
    });
  },
  listAnalyses(params?: { limit?: number; offset?: number }): Promise<{ analyses: AnalysisSummary[] }> {
    const search = new URLSearchParams();
    if (params?.limit !== undefined) search.set("limit", String(params.limit));
    if (params?.offset !== undefined) search.set("offset", String(params.offset));
    const qs = search.toString();
    return requestV1(`/analyses${qs ? `?${qs}` : ""}`);
  },
  getAnalysis(id: number): Promise<AnalysisDetail> {
    return requestV1(`/analyses/${id}`);
  },
  createAnalysis(body: CreateAnalysisPayload): Promise<AnalysisDetail> {
    return requestV1("/analyses", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  reviewAnalysis(
    id: number,
    body: {
      stance: "approve" | "reject" | "conditional";
      verdict?: DecisionVerdict;
      reason: string;
    },
  ): Promise<AnalysisDetail> {
    return requestV1(`/analyses/${id}/review`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  listAiSystems(): Promise<{ systems: AiSystemRecord[] }> {
    return requestV1("/ai-systems");
  },
  getAiSystem(id: number): Promise<AiSystemRecord> {
    return requestV1(`/ai-systems/${id}`);
  },
  createAiSystem(body: {
    name: string;
    purpose: string;
    ownerName: string;
    domain?: string;
    riskTier?: "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
    deploymentStatus?: "SANDBOX" | "STAGING" | "PRODUCTION";
    documentationUrl?: string;
  }): Promise<AiSystemRecord> {
    return requestV1("/ai-systems", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  updateAiSystem(
    id: number,
    body: {
      name?: string;
      purpose?: string;
      ownerName?: string;
      domain?: string;
      riskTier?: "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
      deploymentStatus?: "SANDBOX" | "STAGING" | "PRODUCTION";
      lifecycleStatus?: "ACTIVE" | "REVIEW" | "RETIRED";
      documentationUrl?: string | null;
    },
  ): Promise<AiSystemRecord> {
    return requestV1(`/ai-systems/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },
  deleteAiSystem(id: number): Promise<{ deletedId: number }> {
    return requestV1(`/ai-systems/${id}`, { method: "DELETE" });
  },
  listAuditEvents(params?: { limit?: number; offset?: number; resourceType?: string }): Promise<{ events: AuditEventRecord[] }> {
    const search = new URLSearchParams();
    if (params?.limit !== undefined) search.set("limit", String(params.limit));
    if (params?.offset !== undefined) search.set("offset", String(params.offset));
    if (params?.resourceType) search.set("resourceType", params.resourceType);
    const qs = search.toString();
    return requestV1(`/audit${qs ? `?${qs}` : ""}`);
  },
  verifyAuditIntegrity(): Promise<AuditIntegrityReport> {
    return requestV1("/audit/verify");
  },
  createWorkspace(body: { name: string; description?: string }): Promise<{ id: number; slug: string; name: string; description: string | null; role: string; createdAt: string }> {
    return requestV1("/workspaces", { method: "POST", body: JSON.stringify(body) });
  },
  updateWorkspace(workspaceId: number, body: { name?: string; description?: string | null }): Promise<{ id: number; slug: string; name: string; description: string | null; createdAt: string }> {
    return requestV1(`/workspaces/${workspaceId}`, { method: "PATCH", body: JSON.stringify(body) });
  },
  listWorkspaceMembers(workspaceId: number): Promise<{ members: WorkspaceMemberRecord[] }> {
    return requestV1(`/workspaces/${workspaceId}/members`);
  },
  addWorkspaceMember(
    workspaceId: number,
    body: { email: string; role: "owner" | "administrator" | "analyst" | "reviewer" | "viewer" },
  ): Promise<WorkspaceMemberRecord> {
    return requestV1(`/workspaces/${workspaceId}/members`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  removeWorkspaceMember(workspaceId: number, memberId: number): Promise<{ deletedId: number }> {
    return requestV1(`/workspaces/${workspaceId}/members/${memberId}`, { method: "DELETE" });
  },
  listProjects(): Promise<{ projects: ProjectRecord[] }> {
    return requestV1("/projects");
  },
  createProject(body: {
    name: string;
    description?: string;
    domain?: string;
  }): Promise<ProjectRecord> {
    return requestV1("/projects", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  listDatasets(): Promise<{ datasets: DatasetRecord[] }> {
    return requestV1("/datasets");
  },
  createDataset(body: {
    name: string;
    description?: string;
    rowCount: number;
    columnCount: number;
    schema: unknown[];
  }): Promise<DatasetRecord> {
    return requestV1("/datasets", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  listDecisions(params?: {
    limit?: number;
    offset?: number;
    decision?: DecisionVerdict;
  }): Promise<DecisionListResponse> {
    const search = new URLSearchParams();
    if (params?.limit !== undefined) search.set("limit", String(params.limit));
    if (params?.offset !== undefined) search.set("offset", String(params.offset));
    if (params?.decision) search.set("decision", params.decision);
    const qs = search.toString();
    return requestV1<DecisionListResponse>(`/decisions${qs ? `?${qs}` : ""}`);
  },
  getDecision(id: number): Promise<DecisionRecord> {
    return requestV1<DecisionRecord>(`/decisions/${id}`);
  },
  getDecisionFeedback(decisionId: number): Promise<{ feedback: DecisionFeedbackRecord[] }> {
    return requestV1<{ feedback: DecisionFeedbackRecord[] }>(`/decisions/${decisionId}/feedback`);
  },
  submitDecisionFeedback(
    decisionId: number,
    body: { userFeedback: "approve" | "reject"; comment?: string },
  ): Promise<{ id: number; decisionId: number; userFeedback: string; timestamp: string }> {
    return requestV1(`/decisions/${decisionId}/feedback`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  overrideDecision(body: {
    decisionId: number;
    overrideDecision: DecisionVerdict;
    reason: string;
  }): Promise<DecisionRecord> {
    return requestV1<DecisionRecord>("/governance/override", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  getWeights(): Promise<FrameworkScores> {
    return requestV1<FrameworkScores>("/weights");
  },
  updateWeights(body: FrameworkScores): Promise<FrameworkScores> {
    return requestV1<FrameworkScores>("/weights", {
      method: "PUT",
      body: JSON.stringify(body),
    });
  },
  listRisks(): Promise<{ risks: PersistedRiskRecord[] }> {
    return requestV1<{ risks: PersistedRiskRecord[] }>("/risks");
  },
  createRisk(body: {
    aiSystemId?: number;
    title: string;
    description?: string;
    category: string;
    nistFunction?: "GOVERN" | "MAP" | "MEASURE" | "MANAGE";
    likelihood: number;
    impact: number;
    residualLikelihood?: number;
    residualImpact?: number;
    ownerName: string;
    evidenceRefs?: string[];
    mitigationPlan: string;
    status?: "OPEN" | "IN_PROGRESS" | "MITIGATED";
    reviewDate?: string;
  }): Promise<PersistedRiskRecord> {
    return requestV1<PersistedRiskRecord>("/risks", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  updateRisk(
    id: number,
    body: {
      title?: string;
      description?: string | null;
      category?: string;
      nistFunction?: "GOVERN" | "MAP" | "MEASURE" | "MANAGE";
      likelihood?: number;
      impact?: number;
      residualLikelihood?: number;
      residualImpact?: number;
      ownerName?: string;
      evidenceRefs?: string[];
      mitigationPlan?: string;
      status?: "OPEN" | "IN_PROGRESS" | "MITIGATED";
      reviewDate?: string;
    },
  ): Promise<PersistedRiskRecord> {
    return requestV1<PersistedRiskRecord>(`/risks/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },
  deleteRisk(id: number): Promise<{ deletedId: number }> {
    return requestV1<{ deletedId: number }>(`/risks/${id}`, {
      method: "DELETE",
    });
  },
  listFairnessEvaluations(): Promise<{ evaluations: PersistedFairnessEvaluationRecord[] }> {
    return requestV1<{ evaluations: PersistedFairnessEvaluationRecord[] }>("/fairness/evaluations");
  },
  getFairnessEvaluation(id: number): Promise<PersistedFairnessEvaluationRecord> {
    return requestV1<PersistedFairnessEvaluationRecord>(`/fairness/evaluations/${id}`);
  },
  createFairnessEvaluation(body: {
    datasetId?: number;
    datasetName: string;
    evaluationName: string;
    protectedAttribute: string;
    positiveOutcomeLabel: string;
    referenceGroup: string;
    comparisonConvention: string;
    totalRows: number;
    evaluatedRows: number;
    excludedMissingGroupRows: number;
    excludedMissingOutcomeRows: number;
    excludedInvalidOutcomeRows?: number;
    groupResults: FairnessGroupResultDto[];
    intersectional?: {
      secondaryColumn: string;
      sufficientData: boolean;
      minCellCount: number;
      cells: Array<{
        label: string;
        eligibleCount: number;
        positiveCount: number;
        ratePct: number | null;
      }>;
    } | null;
    demographicParityDifference: number | null;
    disparateImpactRatio: number | null;
    hasSmallSampleWarning: boolean;
    methodologyVersion: string;
    scopeLimitations: string[];
  }): Promise<PersistedFairnessEvaluationRecord> {
    return requestV1<PersistedFairnessEvaluationRecord>("/fairness/evaluations", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  deleteFairnessEvaluation(id: number): Promise<{ deletedId: number }> {
    return requestV1<{ deletedId: number }>(`/fairness/evaluations/${id}`, { method: "DELETE" });
  },
  getReportsBundle(): Promise<WorkspaceReportBundle> {
    return requestV1<WorkspaceReportBundle>("/reports/bundle");
  },
  listSimulations(): Promise<{ simulations: SimulationScenarioRecord[] }> {
    return requestV1<{ simulations: SimulationScenarioRecord[] }>("/simulations");
  },
  createSimulation(body: {
    aiSystemId?: number;
    name: string;
    description: string;
    decisionContext: string;
    mode?: "human" | "ai";
    decisionOwner?: string;
    benefits?: string;
    potentialHarms?: string;
    safeguards?: string;
    stakeholders: string[];
    evidence: string[];
    selectedFrameworks: CognitionFrameworkId[];
    assumptions: string[];
    perspectives: PerspectiveRoleId[];
    variations: SimulationVariationSpec[];
  }): Promise<SimulationScenarioRecord> {
    return requestV1<SimulationScenarioRecord>("/simulations", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  executeSimulation(
    id: number,
  ): Promise<{ runId: number; runs: SimulationRunRecord[] }> {
    return requestV1(`/simulations/${id}/execute`, {
      method: "POST",
    });
  },
  getSimulationResults(
    id: number,
  ): Promise<{ scenario: SimulationScenarioRecord; runs: SimulationRunRecord[] }> {
    return requestV1(`/simulations/${id}/results`);
  },
  listExperiments(): Promise<{ experiments: ResearchExperimentRecord[] }> {
    return requestV1<{ experiments: ResearchExperimentRecord[] }>("/experiments");
  },
  createExperiment(body: {
    projectId?: number;
    name: string;
    researchQuestion: string;
    hypothesis: string;
    baselineScenario: CreateAnalysisPayload;
    selectedFrameworks: CognitionFrameworkId[];
    controlledVariables: string[];
    variations: ExperimentVariationSpec[];
    includeDefaultWeightSensitivity?: boolean;
    expectedObservations?: string;
    methodologyNotes: string;
  }): Promise<ResearchExperimentRecord> {
    return requestV1<ResearchExperimentRecord>("/experiments", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  executeExperiment(
    id: number,
  ): Promise<{ runId: number; runs: ExperimentRunResultRecord[] }> {
    return requestV1(`/experiments/${id}/execute`, {
      method: "POST",
    });
  },
  getExperimentResults(
    id: number,
  ): Promise<{ experiment: ResearchExperimentRecord; runs: ExperimentRunResultRecord[] }> {
    return requestV1(`/experiments/${id}/results`);
  },
};
