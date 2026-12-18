export type DecisionVerdict = "APPROVED" | "CONDITIONAL" | "FLAGGED" | "BLOCKED";

export interface ApiMeta {
  requestId: string;
  timestamp: string;
}

export interface ApiSuccessEnvelope<T> {
  ok: true;
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorEnvelope {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
  meta: ApiMeta;
}

export interface FrameworkScores {
  utilitarian: number;
  deontological: number;
  virtue: number;
  care: number;
  context: number;
}

export interface DecisionRecord {
  id: number;
  scenario: string;
  ethicalScore: number;
  decision: DecisionVerdict;
  explanation: string;
  alternatives: string[];
  frameworkScores: FrameworkScores;
  timestamp: string;
  isOverridden: boolean;
  overrideDecision: DecisionVerdict | null;
  overrideReason: string | null;
}

export interface DecisionListResponse {
  decisions: DecisionRecord[];
  total: number;
  offset: number;
  limit: number;
}

export interface AIProviderStatus {
  provider: "ollama" | "disabled" | "openai";
  locality: "local" | "cloud" | "none";
  available: boolean;
  state: "available" | "server_unreachable" | "model_missing" | "timeout" | "disabled";
  mode: "local-llm" | "cloud-llm" | "rule-based-fallback";
  endpoint?: string;
  configuredModel?: string;
  installedModels: string[];
  reason: string;
  checkedAt: string;
}

export interface DatabaseHealth {
  connected: boolean;
  dialect: "postgresql" | "sqlite";
  driver?: "postgres" | "pglite";
  dbPath: string;
  migrationsOk?: boolean;
  appliedMigrations?: number;
  expectedMigrations?: number;
  pendingMigrations?: string[];
  integrityOk: boolean;
  tables: {
    decisions: number;
    feedback: number;
    ethical_weights: number;
  };
  error?: string;
}

export interface PlatformDivision {
  id: "cognition" | "fairness" | "risk" | "explainability" | "simulation" | "governance";
  name: string;
  description: string;
  status: "foundation" | "planned";
}

export interface SystemStatusV1 {
  status: "online" | "degraded";
  version: string;
  uptimeSeconds: number;
  database: DatabaseHealth;
  aiProvider: AIProviderStatus;
  stats: {
    totalDecisions: number;
    approvedCount: number;
    conditionalCount: number;
    flaggedCount: number;
    blockedCount: number;
    averageScore: number;
  };
  divisions: PlatformDivision[];
}

export interface ReadinessV1 {
  ready: boolean;
  status: "ready" | "degraded" | "unavailable";
  database: DatabaseHealth;
  aiProvider: AIProviderStatus;
  timestamp: string;
}

export type WorkspaceRole = "owner" | "administrator" | "analyst" | "reviewer" | "viewer";

export interface AuthUser {
  id: number;
  email: string;
  displayName: string;
  isActive: boolean;
  createdAt: string;
}

export interface WorkspaceSummary {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  role: WorkspaceRole;
  createdAt: string;
}

export interface AuthMeResponse {
  authenticated: boolean;
  setupRequired: boolean;
  user: AuthUser | null;
  activeWorkspaceId: number | null;
  workspaces: WorkspaceSummary[];
}

export type CognitionFrameworkId = "utilitarian" | "deontological" | "virtue" | "care" | "context";

export interface CreateAnalysisPayload {
  mode: "human" | "ai";
  title: string;
  description: string;
  context?: string;
  decisionOwner?: string;
  decisionType?: string;
  stakeholders: string[];
  intendedOutcomes?: string;
  benefits?: string;
  potentialHarms?: string;
  evidence: string[];
  alternatives: string[];
  safeguards?: string;
  additionalContext?: string;
  selectedFrameworks?: CognitionFrameworkId[];
  projectId?: number;
  aiSystemId?: number;
}

export interface AnalysisReviewRecord {
  id: number;
  analysisId: number;
  workspaceId: number;
  reviewerUserId: number;
  reviewerName: string;
  stance: "approve" | "reject" | "conditional";
  verdict: string | null;
  reason: string;
  createdAt: string;
}

export interface AnalysisSummary {
  id: number;
  workspaceId: number;
  projectId?: number | null;
  aiSystemId?: number | null;
  mode: string;
  title: string;
  description: string;
  status: string;
  verdict: string;
  compositeScore: number;
  evaluationMethod: string;
  assessmentVersion: string;
  confidenceLevel: string;
  requiresHumanReview: boolean;
  reviewStatus?: string;
  reviewedVerdict?: string | null;
  reviewReason?: string | null;
  reviewedAt?: string | null;
  criticalAlerts?: string[];
  unresolvedConflicts?: string[];
  conflictSpread?: number | null;
  createdAt: string;
}

export interface AnalysisFrameworkDetail {
  framework: string;
  outcome?: string;
  score: number;
  weightApplied: number;
  reasoning?: string;
  principles: string[];
  supportingEvidence?: string[];
  contradictingEvidence?: string[];
  assumptions?: string[];
  stakeholderImpacts?: string[];
  benefits: string[];
  harms: string[];
  concerns: string[];
  missingEvidence: string[];
  recommendations: string[];
  uncertaintyNote: string;
  rulesApplied: string[];
}

export interface AnalysisDetail extends AnalysisSummary {
  context: string | null;
  decisionOwner: string | null;
  decisionType: string | null;
  intendedOutcomes: string | null;
  benefits: string | null;
  potentialHarms: string | null;
  safeguards: string | null;
  additionalContext: string | null;
  uncertaintyNotes: string;
  scoringMethodNote?: string | null;
  criticalAlerts?: string[];
  unresolvedConflicts?: string[];
  conflictSpread?: number | null;
  optionalLocalAiNote?: string | null;
  frameworks: AnalysisFrameworkDetail[];
  reviews?: AnalysisReviewRecord[];
  stakeholders: Array<{
    id: number;
    name: string;
    groupType: string;
    impactSummary: string;
    vulnerabilityNote: string | null;
  }>;
  evidence: Array<{
    id: number;
    kind: string;
    summary: string;
    sourceRef: string | null;
  }>;
  alternatives: Array<{
    id: number;
    title: string;
    rationale: string;
    tradeoffs: string | null;
  }>;
  recommendations: Array<{
    id: number;
    priority: string;
    action: string;
    rationale: string;
  }>;
}

export interface AiSystemRecord {
  id: number;
  workspaceId: number;
  projectId: number | null;
  name: string;
  purpose: string;
  ownerName: string;
  domain: string;
  riskTier: "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
  deploymentStatus: "SANDBOX" | "STAGING" | "PRODUCTION";
  lifecycleStatus: "ACTIVE" | "REVIEW" | "RETIRED";
  documentationUrl: string | null;
  createdByUserId: number;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEventRecord {
  id: number;
  workspaceId: number | null;
  actorUserId: number | null;
  eventType: string;
  resourceType: string;
  resourceId: string;
  actionSummary: string;
  metadata: Record<string, unknown>;
  prevHash?: string | null;
  eventHash?: string | null;
  createdAt: string;
}

export interface AuditIntegrityReport {
  valid: boolean;
  totalChecked: number;
  chainedCount: number;
  legacyUnchainedCount: number;
  brokenEventId: number | null;
  reason?: string;
}

export interface DecisionFeedbackRecord {
  id: number;
  decisionId: number;
  workspaceId: number | null;
  actorUserId: number | null;
  userFeedback: "approve" | "reject";
  comment: string | null;
  timestamp: string;
}

export interface WorkspaceMemberRecord {
  id: number;
  userId: number;
  email: string;
  displayName: string;
  role: WorkspaceRole;
  createdAt: string;
}

export interface ProjectRecord {
  id: number;
  workspaceId: number;
  name: string;
  description: string | null;
  domain: string;
  createdByUserId: number;
  createdAt: string;
}

export interface DatasetRecord {
  id: number;
  workspaceId: number;
  projectId: number | null;
  name: string;
  description: string | null;
  sourceType: string;
  rowCount: number;
  columnCount: number;
  schema: unknown[];
  createdByUserId: number;
  createdAt: string;
}

export interface PersistedRiskRecord {
  id: number;
  workspaceId: number;
  aiSystemId: number | null;
  title: string;
  description: string | null;
  category: string;
  nistFunction: "GOVERN" | "MAP" | "MEASURE" | "MANAGE";
  likelihood: number;
  impact: number;
  inherentScore: number;
  residualLikelihood: number;
  residualImpact: number;
  residualScore: number;
  inherentSeverity: "LOW" | "MODERATE" | "HIGH" | "CRITICAL" | "SEVERE_LOW_PROBABILITY";
  residualSeverity: "LOW" | "MODERATE" | "HIGH" | "CRITICAL" | "SEVERE_LOW_PROBABILITY";
  ownerName: string;
  evidenceRefs: string[];
  mitigationPlan: string;
  status: "OPEN" | "IN_PROGRESS" | "MITIGATED";
  reviewDate: string;
  history: string[];
  createdByUserId: number;
  createdAt: string;
  updatedAt: string;
}

export interface FairnessGroupResultDto {
  group: string;
  eligibleCount: number;
  positiveCount: number;
  selectionRate: number | null;
  selectionRatePct: number | null;
  diffFromReference: number | null;
  ratioToReference: number | null;
  smallSample: boolean;
  unreliableSample: boolean;
}

export interface PersistedFairnessEvaluationRecord {
  id: number;
  workspaceId: number;
  datasetId: number | null;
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
  evaluatorUserId: number;
  evaluatorName: string;
  createdAt: string;
}

export type PerspectiveRoleId =
  | "decision-maker"
  | "affected-advocate"
  | "vulnerable-advocate"
  | "rights-reviewer"
  | "risk-assessor"
  | "governance-auditor";

export interface SimulationVariationSpec {
  key: string;
  label: string;
  descriptionAppend?: string;
  benefitsOverride?: string;
  harmsOverride?: string;
  safeguardsOverride?: string;
  evidenceAdded?: string[];
  stakeholdersAdded?: string[];
}

export interface SimulationScenarioRecord {
  id: number;
  workspaceId: number;
  aiSystemId: number | null;
  name: string;
  description: string;
  decisionContext: string;
  stakeholders: string[];
  evidence: string[];
  selectedFrameworks: CognitionFrameworkId[];
  assumptions: string[];
  perspectives: PerspectiveRoleId[];
  variations: SimulationVariationSpec[];
  executionConfig: {
    mode: "human" | "ai";
    decisionOwner?: string;
    benefits?: string;
    potentialHarms?: string;
    safeguards?: string;
  };
  createdByUserId: number;
  createdAt: string;
  updatedAt: string;
}

export interface SimulationPerspectiveOutcome {
  role: PerspectiveRoleId;
  roleLabel: string;
  relevantEvidence: string[];
  identifiedBenefits: string[];
  potentialHarms: string[];
  ethicalConcerns: string[];
  missingInformation: string[];
  recommendations: string[];
}

export interface SimulationRunRecord {
  id: number;
  scenarioId: number;
  engineVersion: string;
  status: string;
  initiatedByUserId: number;
  startedAt: string;
  completedAt: string;
  events: Array<{
    id: number;
    stepOrder: number;
    stageName: string;
    status: string;
    detail: string;
  }>;
  results: Array<{
    id: number;
    variantKey: string;
    variantLabel: string;
    verdict: string;
    compositeScore: number;
    conflictSpread: number;
    frameworkResults: Array<{ framework: string; score: number; outcome: string }>;
    perspectives: SimulationPerspectiveOutcome[];
    outcomeDiff: {
      scoreDeltaVsBaseline: number;
      conflictSpreadDelta: number;
      verdictChanged: boolean;
      riskShift: string;
    };
    warnings: string[];
    limitations: string[];
  }>;
}

export interface ExperimentVariationSpec {
  key: string;
  kind: "weight_sensitivity" | "evidence_sensitivity" | "scenario_variation";
  label: string;
  weightOverrides?: Partial<FrameworkScores>;
  evidenceOverride?: string[];
  safeguardsOverride?: string;
  potentialHarmsOverride?: string;
  descriptionAppend?: string;
}

export interface ResearchExperimentRecord {
  id: number;
  workspaceId: number;
  projectId: number | null;
  name: string;
  researchQuestion: string;
  hypothesis: string;
  baselineScenario: CreateAnalysisPayload;
  selectedFrameworks: CognitionFrameworkId[];
  controlledVariables: string[];
  variations: ExperimentVariationSpec[];
  evaluationConfig: { includeDefaultWeightSensitivity?: boolean };
  expectedObservations: string | null;
  methodologyNotes: string;
  createdByUserId: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExperimentRunResultRecord {
  id: number;
  experimentId: number;
  engineVersion: string;
  methodologyVersion: string;
  status: string;
  repeatabilityHash: string;
  summary: {
    totalCases: number;
    baselineVerdict: string;
    baselineScore: number;
    scoreRange: [number, number];
    maxConflictSpread: number;
    verdictFlipCount: number;
    methodologyNotice: string;
  };
  initiatedByUserId: number;
  startedAt: string;
  completedAt: string;
  cases: Array<{
    id: number;
    caseId: number;
    caseKey: string;
    caseKind: string;
    caseLabel: string;
    weights: Record<string, number>;
    verdict: string;
    compositeScore: number;
    conflictSpread: number;
    evidenceCoveragePct: number;
    confidenceLevel: string;
    requiresHumanReview: boolean;
    frameworkOutcomes: Array<{
      framework: string;
      score: number;
      outcome: string;
      weightApplied: number;
    }>;
    missingEvidence: string[];
    uncertaintyNote: string;
    baselineDelta: {
      compositeDelta: number;
      conflictDelta: number;
      verdictChanged: boolean;
      frameworkDeltas: Record<string, number>;
    };
  }>;
}

export interface WorkspaceReportBundle {
  generatedAt: string;
  workspaceId: number;
  summary: {
    decisionsCount: number;
    analysesCount: number;
    fairnessCount: number;
    risksCount: number;
    simulationsCount: number;
    experimentsCount: number;
    auditEventsCount: number;
    auditChainValid: boolean;
  };
  decisions: DecisionRecord[];
  analyses: AnalysisSummary[];
  fairnessEvaluations: PersistedFairnessEvaluationRecord[];
  risks: PersistedRiskRecord[];
  simulations: SimulationScenarioRecord[];
  experiments: ResearchExperimentRecord[];
}




