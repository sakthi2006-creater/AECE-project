import type { EthicalWeightsRecord } from "../repositories/weights.repository.js";
import {
  evaluateCognitionDeterministic,
  type CognitionAnalysisInput,
  type CognitionEvaluationOutput,
  type FrameworkId,
} from "./cognition-engine.js";

export const SIMULATION_ENGINE_VERSION = "aece-sim-v1.0";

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

export interface SimulationScenarioConfig {
  name: string;
  description: string;
  decisionContext: string;
  mode: "human" | "ai";
  decisionOwner?: string;
  benefits?: string;
  potentialHarms?: string;
  safeguards?: string;
  stakeholders: string[];
  evidence: string[];
  selectedFrameworks: FrameworkId[];
  assumptions: string[];
  perspectives: PerspectiveRoleId[];
  variations: SimulationVariationSpec[];
}

export interface PerspectiveEvaluation {
  role: PerspectiveRoleId;
  roleLabel: string;
  relevantEvidence: string[];
  identifiedBenefits: string[];
  potentialHarms: string[];
  ethicalConcerns: string[];
  missingInformation: string[];
  recommendations: string[];
}

export interface SimulationVariantOutcome {
  variantKey: string;
  variantLabel: string;
  verdict: CognitionEvaluationOutput["verdict"];
  compositeScore: number;
  conflictSpread: number;
  frameworkResults: CognitionEvaluationOutput["frameworks"];
  perspectives: PerspectiveEvaluation[];
  outcomeDiff: {
    scoreDeltaVsBaseline: number;
    conflictSpreadDelta: number;
    verdictChanged: boolean;
    riskShift: "REDUCED" | "UNCHANGED" | "INCREASED";
  };
  warnings: string[];
  limitations: string[];
}

export interface SimulationExecutionResult {
  engineVersion: string;
  executedAt: string;
  events: Array<{ stepOrder: number; stageName: string; status: string; detail: string }>;
  variants: SimulationVariantOutcome[];
}

function buildPerspectiveEvaluations(
  roles: PerspectiveRoleId[],
  input: CognitionAnalysisInput,
  evalOut: CognitionEvaluationOutput,
): PerspectiveEvaluation[] {
  const findFw = (id: FrameworkId) => evalOut.frameworks.find((f) => f.framework === id);
  const util = findFw("utilitarian");
  const deon = findFw("deontological");
  const virtue = findFw("virtue");
  const care = findFw("care");
  const ctx = findFw("context");

  return roles.map((role) => {
    switch (role) {
      case "decision-maker":
        return {
          role,
          roleLabel: "Decision-Maker (Operational Evaluator)",
          relevantEvidence: [...input.evidence, ...(ctx?.supportingEvidence ?? [])].slice(0, 6),
          identifiedBenefits: util?.potentialBenefits ?? [],
          potentialHarms: util?.potentialHarms ?? [],
          ethicalConcerns: [
            ...(util?.ethicalConcerns ?? []),
            ...(ctx?.ethicalConcerns ?? []),
          ],
          missingInformation: util?.missingEvidence ?? [],
          recommendations: util?.recommendations ?? [],
        };
      case "affected-advocate":
        return {
          role,
          roleLabel: "Affected Stakeholder Advocate",
          relevantEvidence: care?.supportingEvidence ?? [],
          identifiedBenefits: care?.potentialBenefits ?? [],
          potentialHarms: care?.potentialHarms ?? [],
          ethicalConcerns: care?.ethicalConcerns ?? [],
          missingInformation: care?.missingEvidence ?? [],
          recommendations: care?.recommendations ?? [],
        };
      case "vulnerable-advocate":
        return {
          role,
          roleLabel: "Vulnerable-Group Advocate",
          relevantEvidence: input.stakeholders.filter((s) =>
            /child|elderly|patient|minor|disabled|vulnerable|refugee|low-income/i.test(s),
          ),
          identifiedBenefits: input.safeguards ? [`Safeguards: ${input.safeguards}`] : [],
          potentialHarms: care?.contradictingEvidence ?? [],
          ethicalConcerns: [
            ...(care?.ethicalConcerns ?? []),
            ...evalOut.criticalAlerts.filter((a) => a.includes("CARE_SAFEGUARD")),
          ],
          missingInformation: [
            ...(care?.missingEvidence ?? []),
            "Direct consultation record with vulnerable group advocates.",
          ],
          recommendations: [
            "Require explicit safeguard verification for vulnerable stakeholders before proceeding.",
          ],
        };
      case "rights-reviewer":
        return {
          role,
          roleLabel: "Rights & Duty Reviewer",
          relevantEvidence: deon?.supportingEvidence ?? [],
          identifiedBenefits: deon?.potentialBenefits ?? [],
          potentialHarms: deon?.potentialHarms ?? [],
          ethicalConcerns: deon?.ethicalConcerns ?? [],
          missingInformation: deon?.missingEvidence ?? [],
          recommendations: deon?.recommendations ?? [],
        };
      case "risk-assessor":
        return {
          role,
          roleLabel: "Operational Risk Assessor",
          relevantEvidence: evalOut.evidenceRecords.map((e) => e.summary).slice(0, 5),
          identifiedBenefits: [],
          potentialHarms: [
            ...(util?.potentialHarms ?? []),
            ...evalOut.criticalAlerts,
          ],
          ethicalConcerns: [
            ...evalOut.unresolvedConflicts,
            ...(evalOut.conflictSpread >= 15
              ? [`High inter-framework disagreement (${evalOut.conflictSpread} pts).`]
              : []),
          ],
          missingInformation: [
            ...(!input.potentialHarms ? ["Structured failure-mode harm assessment."] : []),
            ...(!input.safeguards ? ["Operational rollback and safeguard controls."] : []),
          ],
          recommendations: [
            "Log severe or irreversible scenario hazards in Risk Intelligence with residual controls.",
          ],
        };
      case "governance-auditor":
        return {
          role,
          roleLabel: "Governance & Accountability Auditor",
          relevantEvidence: [
            ...(input.decisionOwner ? [`Owner: ${input.decisionOwner}`] : []),
            ...(virtue?.supportingEvidence ?? []),
          ],
          identifiedBenefits: virtue?.potentialBenefits ?? [],
          potentialHarms: virtue?.potentialHarms ?? [],
          ethicalConcerns: [
            ...(virtue?.ethicalConcerns ?? []),
            ...(evalOut.requiresHumanReview ? ["Mandatory human governance sign-off required."] : []),
          ],
          missingInformation: virtue?.missingEvidence ?? [],
          recommendations: virtue?.recommendations ?? [],
        };
    }
  });
}

export function executeSimulationDeterministic(
  config: SimulationScenarioConfig,
  weights: EthicalWeightsRecord,
): SimulationExecutionResult {
  const executedAt = new Date().toISOString();
  const events: SimulationExecutionResult["events"] = [
    {
      stepOrder: 1,
      stageName: "Configuration Validation",
      status: "completed",
      detail: `Validated scenario "${config.name}" with ${config.selectedFrameworks.length} framework(s) and ${config.perspectives.length} computational perspective(s).`,
    },
  ];

  const baseInput: CognitionAnalysisInput = {
    mode: config.mode,
    title: config.name,
    description: config.description,
    context: config.decisionContext,
    decisionOwner: config.decisionOwner,
    stakeholders: config.stakeholders,
    benefits: config.benefits,
    potentialHarms: config.potentialHarms,
    evidence: config.evidence,
    alternatives: [],
    safeguards: config.safeguards,
    additionalContext:
      config.assumptions.length > 0
        ? `Assumptions: ${config.assumptions.join("; ")}`
        : undefined,
    selectedFrameworks: config.selectedFrameworks,
  };

  const baselineEval = evaluateCognitionDeterministic(baseInput, weights);
  events.push({
    stepOrder: 2,
    stageName: "Baseline Cognition Evaluation",
    status: "completed",
    detail: `Baseline verdict ${baselineEval.verdict} (composite ${baselineEval.compositeScore}, spread ${baselineEval.conflictSpread} pts).`,
  });

  const basePerspectives = buildPerspectiveEvaluations(config.perspectives, baseInput, baselineEval);
  events.push({
    stepOrder: 3,
    stageName: "Stakeholder Perspective Synthesis",
    status: "completed",
    detail: `Generated ${basePerspectives.length} computational perspective evaluation(s).`,
  });

  const sharedLimitations = [
    "Deterministic scenario-analysis output based on configured assumptions and AECE rubric rules; not a probabilistic real-world outcome prediction.",
    `Assumptions declared: ${config.assumptions.length > 0 ? config.assumptions.join("; ") : "None explicitly configured"}.`,
    baselineEval.uncertaintyNotes,
  ];

  const variants: SimulationVariantOutcome[] = [
    {
      variantKey: "baseline",
      variantLabel: "Baseline Scenario",
      verdict: baselineEval.verdict,
      compositeScore: baselineEval.compositeScore,
      conflictSpread: baselineEval.conflictSpread,
      frameworkResults: baselineEval.frameworks,
      perspectives: basePerspectives,
      outcomeDiff: {
        scoreDeltaVsBaseline: 0,
        conflictSpreadDelta: 0,
        verdictChanged: false,
        riskShift: "UNCHANGED",
      },
      warnings: [...baselineEval.criticalAlerts, ...baselineEval.unresolvedConflicts],
      limitations: sharedLimitations,
    },
  ];

  for (const variation of config.variations) {
    const varInput: CognitionAnalysisInput = {
      ...baseInput,
      title: `${config.name} [${variation.label}]`,
      description: variation.descriptionAppend
        ? `${config.description}\n${variation.descriptionAppend}`
        : config.description,
      benefits: variation.benefitsOverride ?? config.benefits,
      potentialHarms: variation.harmsOverride ?? config.potentialHarms,
      safeguards: variation.safeguardsOverride ?? config.safeguards,
      evidence: [...config.evidence, ...(variation.evidenceAdded ?? [])],
      stakeholders: [...config.stakeholders, ...(variation.stakeholdersAdded ?? [])],
    };

    const varEval = evaluateCognitionDeterministic(varInput, weights);
    const varPerspectives = buildPerspectiveEvaluations(config.perspectives, varInput, varEval);
    const scoreDelta = Number((varEval.compositeScore - baselineEval.compositeScore).toFixed(1));
    const conflictDelta = Number((varEval.conflictSpread - baselineEval.conflictSpread).toFixed(1));
    const riskShift =
      varEval.criticalAlerts.length < baselineEval.criticalAlerts.length || scoreDelta >= 5
        ? "REDUCED"
        : varEval.criticalAlerts.length > baselineEval.criticalAlerts.length || scoreDelta <= -5
          ? "INCREASED"
          : "UNCHANGED";

    variants.push({
      variantKey: variation.key,
      variantLabel: variation.label,
      verdict: varEval.verdict,
      compositeScore: varEval.compositeScore,
      conflictSpread: varEval.conflictSpread,
      frameworkResults: varEval.frameworks,
      perspectives: varPerspectives,
      outcomeDiff: {
        scoreDeltaVsBaseline: scoreDelta,
        conflictSpreadDelta: conflictDelta,
        verdictChanged: varEval.verdict !== baselineEval.verdict,
        riskShift,
      },
      warnings: [...varEval.criticalAlerts, ...varEval.unresolvedConflicts],
      limitations: [...sharedLimitations, varEval.uncertaintyNotes],
    });
  }

  events.push({
    stepOrder: 4,
    stageName: "Scenario Variation Comparison",
    status: "completed",
    detail: `Evaluated ${variants.length} scenario state(s) (1 baseline + ${config.variations.length} variation(s)).`,
  });

  return {
    engineVersion: SIMULATION_ENGINE_VERSION,
    executedAt,
    events,
    variants,
  };
}
