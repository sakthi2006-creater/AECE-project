import crypto from "node:crypto";
import type { EthicalWeightsRecord } from "../repositories/weights.repository.js";
import {
  evaluateCognitionDeterministic,
  type CognitionAnalysisInput,
  type CognitionEvaluationOutput,
  type FrameworkId,
} from "./cognition-engine.js";

export const RESEARCH_ENGINE_VERSION = "aece-research-v1.0";
export const RESEARCH_METHODOLOGY_VERSION = "aece-exp-methodology-v1.0";

export interface ExperimentVariationSpec {
  key: string;
  kind: "weight_sensitivity" | "evidence_sensitivity" | "scenario_variation";
  label: string;
  weightOverrides?: Partial<EthicalWeightsRecord>;
  evidenceOverride?: string[];
  safeguardsOverride?: string;
  potentialHarmsOverride?: string;
  descriptionAppend?: string;
}

export interface ResearchExperimentConfig {
  name: string;
  researchQuestion: string;
  hypothesis: string;
  baselineScenario: CognitionAnalysisInput;
  selectedFrameworks: FrameworkId[];
  controlledVariables: string[];
  variations: ExperimentVariationSpec[];
  includeDefaultWeightSensitivity?: boolean;
  methodologyNotes: string;
}

export interface ExperimentCaseExecution {
  caseKey: string;
  caseKind: "baseline" | "weight_sensitivity" | "evidence_sensitivity" | "scenario_variation";
  caseLabel: string;
  input: CognitionAnalysisInput;
  weights: EthicalWeightsRecord;
  verdict: CognitionEvaluationOutput["verdict"];
  compositeScore: number;
  conflictSpread: number;
  evidenceCoveragePct: number;
  confidenceLevel: CognitionEvaluationOutput["confidenceLevel"];
  requiresHumanReview: boolean;
  frameworkOutcomes: Array<{
    framework: FrameworkId;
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
}

export interface ResearchExperimentExecutionResult {
  engineVersion: string;
  methodologyVersion: string;
  executedAt: string;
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
  cases: ExperimentCaseExecution[];
}

function computeEvidenceCoveragePct(input: CognitionAnalysisInput): number {
  const checks = [
    Boolean(input.benefits?.trim()),
    Boolean(input.potentialHarms?.trim()),
    Boolean(input.safeguards?.trim()),
    Boolean(input.context?.trim()),
    Boolean(input.decisionOwner?.trim()),
    input.stakeholders.length > 0,
    input.evidence.length > 0,
    input.alternatives.length > 0,
  ];
  const passed = checks.filter(Boolean).length;
  return Number(((passed / checks.length) * 100).toFixed(1));
}

export function executeResearchExperimentDeterministic(
  config: ResearchExperimentConfig,
  baseWeights: EthicalWeightsRecord,
): ResearchExperimentExecutionResult {
  const executedAt = new Date().toISOString();

  const baselineInput: CognitionAnalysisInput = {
    ...config.baselineScenario,
    selectedFrameworks: config.selectedFrameworks,
  };

  const baselineEval = evaluateCognitionDeterministic(baselineInput, baseWeights);
  const baselineCoverage = computeEvidenceCoveragePct(baselineInput);

  const baselineCase: ExperimentCaseExecution = {
    caseKey: "baseline",
    caseKind: "baseline",
    caseLabel: "Baseline Control Case",
    input: baselineInput,
    weights: baseWeights,
    verdict: baselineEval.verdict,
    compositeScore: baselineEval.compositeScore,
    conflictSpread: baselineEval.conflictSpread,
    evidenceCoveragePct: baselineCoverage,
    confidenceLevel: baselineEval.confidenceLevel,
    requiresHumanReview: baselineEval.requiresHumanReview,
    frameworkOutcomes: baselineEval.frameworks.map((f) => ({
      framework: f.framework,
      score: f.score,
      outcome: f.outcome,
      weightApplied: f.weightApplied,
    })),
    missingEvidence: baselineEval.evidenceRecords
      .filter((e) => e.kind === "missing")
      .map((e) => e.summary),
    uncertaintyNote: baselineEval.uncertaintyNotes,
    baselineDelta: {
      compositeDelta: 0,
      conflictDelta: 0,
      verdictChanged: false,
      frameworkDeltas: Object.fromEntries(baselineEval.frameworks.map((f) => [f.framework, 0])),
    },
  };

  const variationsToRun: ExperimentVariationSpec[] = [...config.variations];
  if (config.includeDefaultWeightSensitivity && variationsToRun.length === 0) {
    variationsToRun.push({
      key: "deon-priority-sensitivity",
      kind: "weight_sensitivity",
      label: "Deontological Priority Sensitivity (0.60)",
      weightOverrides: {
        utilitarian: 0.1,
        deontological: 0.6,
        virtue: 0.1,
        care: 0.1,
        context: 0.1,
      },
    });
  }

  const cases: ExperimentCaseExecution[] = [baselineCase];

  for (const v of variationsToRun) {
    const varWeights: EthicalWeightsRecord = {
      ...baseWeights,
      ...(v.weightOverrides ?? {}),
    };
    const varInput: CognitionAnalysisInput = {
      ...baselineInput,
      description: v.descriptionAppend
        ? `${baselineInput.description}\n${v.descriptionAppend}`
        : baselineInput.description,
      evidence: v.evidenceOverride ?? baselineInput.evidence,
      safeguards: v.safeguardsOverride ?? baselineInput.safeguards,
      potentialHarms: v.potentialHarmsOverride ?? baselineInput.potentialHarms,
    };

    const varEval = evaluateCognitionDeterministic(varInput, varWeights);
    const frameworkDeltas: Record<string, number> = {};
    for (const fw of varEval.frameworks) {
      const baseFw = baselineEval.frameworks.find((b) => b.framework === fw.framework);
      frameworkDeltas[fw.framework] = baseFw
        ? Number((fw.score - baseFw.score).toFixed(1))
        : 0;
    }

    cases.push({
      caseKey: v.key,
      caseKind: v.kind,
      caseLabel: v.label,
      input: varInput,
      weights: varWeights,
      verdict: varEval.verdict,
      compositeScore: varEval.compositeScore,
      conflictSpread: varEval.conflictSpread,
      evidenceCoveragePct: computeEvidenceCoveragePct(varInput),
      confidenceLevel: varEval.confidenceLevel,
      requiresHumanReview: varEval.requiresHumanReview,
      frameworkOutcomes: varEval.frameworks.map((f) => ({
        framework: f.framework,
        score: f.score,
        outcome: f.outcome,
        weightApplied: f.weightApplied,
      })),
      missingEvidence: varEval.evidenceRecords
        .filter((e) => e.kind === "missing")
        .map((e) => e.summary),
      uncertaintyNote: varEval.uncertaintyNotes,
      baselineDelta: {
        compositeDelta: Number((varEval.compositeScore - baselineEval.compositeScore).toFixed(1)),
        conflictDelta: Number((varEval.conflictSpread - baselineEval.conflictSpread).toFixed(1)),
        verdictChanged: varEval.verdict !== baselineEval.verdict,
        frameworkDeltas,
      },
    });
  }

  const scores = cases.map((c) => c.compositeScore);
  const repeatabilityPayload = JSON.stringify({
    engineVersion: RESEARCH_ENGINE_VERSION,
    methodologyVersion: RESEARCH_METHODOLOGY_VERSION,
    cases: cases.map((c) => ({
      caseKey: c.caseKey,
      verdict: c.verdict,
      compositeScore: c.compositeScore,
      conflictSpread: c.conflictSpread,
      frameworkOutcomes: c.frameworkOutcomes,
    })),
  });
  const repeatabilityHash = crypto
    .createHash("sha256")
    .update(repeatabilityPayload)
    .digest("hex");

  return {
    engineVersion: RESEARCH_ENGINE_VERSION,
    methodologyVersion: RESEARCH_METHODOLOGY_VERSION,
    executedAt,
    repeatabilityHash,
    summary: {
      totalCases: cases.length,
      baselineVerdict: baselineEval.verdict,
      baselineScore: baselineEval.compositeScore,
      scoreRange: [Math.min(...scores), Math.max(...scores)],
      maxConflictSpread: Math.max(...cases.map((c) => c.conflictSpread)),
      verdictFlipCount: cases.filter((c) => c.baselineDelta.verdictChanged).length,
      methodologyNotice:
        "Deterministic rubric sensitivity and comparative scenario analysis. Outputs measure rule-engine behavior across controlled variations and do not establish statistical significance or real-world causal inference.",
    },
    cases,
  };
}
