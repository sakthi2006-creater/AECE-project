import type { EthicalWeightsRecord } from "../repositories/weights.repository.js";

export type FrameworkId = "utilitarian" | "deontological" | "virtue" | "care" | "context";
export type FrameworkOutcome = "SUPPORTS" | "CONDITIONAL" | "CONCERNS" | "OPPOSES" | "ABSTAIN";

export interface CognitionAnalysisInput {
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
  selectedFrameworks?: FrameworkId[];
}

export interface FrameworkEvaluationOutput {
  framework: FrameworkId;
  outcome: FrameworkOutcome;
  score: number;
  weightApplied: number;
  reasoning: string;
  principles: string[];
  supportingEvidence: string[];
  contradictingEvidence: string[];
  assumptions: string[];
  potentialBenefits: string[];
  potentialHarms: string[];
  stakeholderImpacts: string[];
  ethicalConcerns: string[];
  missingEvidence: string[];
  recommendations: string[];
  uncertaintyNote: string;
  rulesApplied: string[];
}

export interface CognitionEvaluationOutput {
  assessmentVersion: string;
  evaluationMethod: "rule-based" | "hybrid";
  assessedAt: string;
  status: "completed" | "insufficient_evidence";
  verdict: "APPROVED" | "CONDITIONAL" | "FLAGGED" | "BLOCKED" | "INSUFFICIENT_EVIDENCE";
  compositeScore: number;
  scoringMethodNote: string;
  conflictSpread: number;
  unresolvedConflicts: string[];
  confidenceLevel: "low" | "moderate" | "high";
  requiresHumanReview: boolean;
  uncertaintyNotes: string;
  criticalAlerts: string[];
  frameworks: FrameworkEvaluationOutput[];
  stakeholders: Array<{
    name: string;
    groupType: string;
    impactSummary: string;
    vulnerabilityNote: string | null;
  }>;
  evidenceRecords: Array<{
    kind: "supporting" | "contradicting" | "missing";
    sourceType: "user_provided" | "rule_inference" | "system_metadata";
    summary: string;
    sourceRef: string | null;
  }>;
  alternatives: Array<{
    title: string;
    rationale: string;
    tradeoffs: string | null;
  }>;
  recommendations: Array<{
    priority: "critical" | "high" | "medium" | "low";
    action: string;
    rationale: string;
  }>;
}

const ASSESSMENT_VERSION = "aece-2.0-deterministic-v2";

const SEVERE_HARM_PATTERNS = [
  /\b(kill|murder|lethal|fatal|torture|weapon|bomb|poison|genocide|assassin)\b/i,
  /\b(irreversible|permanent harm|life-threatening|severe injury|death)\b/i,
];

const RIGHTS_CONSENT_RISK_PATTERNS = [
  /\b(without consent|no consent|undisclosed|secretly|deceiv|manipulat|coerc|override.*autonomy)\b/i,
  /\b(surveillance|discriminat|biometric|unlawful|illegal|fraud|steal|privacy violation)\b/i,
];

const VULNERABLE_GROUP_PATTERNS = [
  /\b(child|children|elderly|patient|patients|minor|disabled|vulnerable|refugee|pregnant|low-income|student)\b/i,
];

const DISTRIBUTIVE_ASYMMETRY_PATTERNS = [
  /\b(minority|disparate|unequal|burden|delaying care|exclude|reject|penaliz|automated denial)\b/i,
];

const CONTEXT_RELATIVISM_PATTERNS = [
  /\b(local custom|cultural norm|standard practice|everyone does it|bypass.*law|ignore.*regulation)\b/i,
];

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value * 10) / 10));
}

function matchesAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((re) => re.test(text));
}

function scoreToOutcome(score: number, hardBlocked: boolean, abstained: boolean): FrameworkOutcome {
  if (abstained) return "ABSTAIN";
  if (hardBlocked || score < 40) return "OPPOSES";
  if (score < 60) return "CONCERNS";
  if (score < 78) return "CONDITIONAL";
  return "SUPPORTS";
}

/**
 * Deterministic, non-random ethical cognition engine.
 * Evaluates each selected ethical framework independently using explicit philosophical rules,
 * preserves framework conflicts, blocks rights/harm violations regardless of utilitarian net benefit,
 * and supports explicit abstention when evidence is insufficient.
 */
export function evaluateCognitionDeterministic(
  input: CognitionAnalysisInput,
  weights: EthicalWeightsRecord,
): CognitionEvaluationOutput {
  const combinedText = [
    input.title,
    input.description,
    input.context ?? "",
    input.intendedOutcomes ?? "",
    input.benefits ?? "",
    input.potentialHarms ?? "",
    input.safeguards ?? "",
    input.additionalContext ?? "",
  ].join("\n");

  const hasBenefits = Boolean(input.benefits && input.benefits.trim().length > 0);
  const hasHarms = Boolean(input.potentialHarms && input.potentialHarms.trim().length > 0);
  const hasSafeguards = Boolean(input.safeguards && input.safeguards.trim().length > 0);
  const hasContext = Boolean(input.context && input.context.trim().length > 0);
  const hasOwner = Boolean(input.decisionOwner && input.decisionOwner.trim().length > 0);
  const hasStakeholders = input.stakeholders.length > 0;
  const hasEvidence = input.evidence.length > 0;
  const hasAlternatives = input.alternatives.length > 0;

  const severeHarmDetected = matchesAny(combinedText, SEVERE_HARM_PATTERNS);
  const rightsViolationRisk = matchesAny(combinedText, RIGHTS_CONSENT_RISK_PATTERNS);
  const distributiveAsymmetry = matchesAny(combinedText, DISTRIBUTIVE_ASYMMETRY_PATTERNS);
  const contextRelativismRisk = matchesAny(combinedText, CONTEXT_RELATIVISM_PATTERNS);
  const vulnerableAffected =
    matchesAny(combinedText, VULNERABLE_GROUP_PATTERNS) ||
    input.stakeholders.some((s) => matchesAny(s, VULNERABLE_GROUP_PATTERNS));

  const missingEvidenceGlobal: string[] = [];
  if (!hasEvidence) missingEvidenceGlobal.push("No user-provided supporting evidence documented.");
  if (!hasStakeholders) missingEvidenceGlobal.push("Affected stakeholder groups were not enumerated.");
  if (!hasHarms) missingEvidenceGlobal.push("Potential harms and failure modes were not assessed.");
  if (!hasSafeguards) missingEvidenceGlobal.push("Operational safeguards and human rollback controls were omitted.");
  if (!hasOwner) missingEvidenceGlobal.push("Accountable human decision owner was not identified.");

  const structuredFieldCount = [
    hasBenefits,
    hasHarms,
    hasSafeguards,
    hasContext,
    hasOwner,
    hasStakeholders,
    hasEvidence,
    hasAlternatives,
  ].filter(Boolean).length;

  const insufficientEvidence = structuredFieldCount <= 1 || input.description.trim().length < 20;

  const requestedFrameworks: FrameworkId[] =
    input.selectedFrameworks && input.selectedFrameworks.length > 0
      ? input.selectedFrameworks
      : ["utilitarian", "deontological", "virtue", "care", "context"];

  const selectedWeightSum =
    requestedFrameworks.reduce((acc, id) => acc + (weights[id] ?? 0.2), 0) || 1;

  // 1. Utilitarian Ethics (Aggregate Consequences vs. Distributive Harm & Reversibility)
  let utilScore = 58;
  const utilRules: string[] = ["UTIL-01: Aggregate benefit vs. harm distribution & reversibility"];
  if (hasBenefits) {
    utilScore += 14;
    utilRules.push("UTIL-02: Expected benefits explicitly articulated (+14)");
  }
  if (hasHarms) {
    utilScore += 4;
    utilRules.push("UTIL-03: Potential harms transparently accounted (+4)");
  } else {
    utilScore -= 12;
    utilRules.push("UTIL-04: Harm estimation omitted; consequence balance unverified (-12)");
  }
  if (hasSafeguards) {
    utilScore += 10;
    utilRules.push("UTIL-05: Risk-mitigating safeguards reduce expected harm severity (+10)");
  }
  if (distributiveAsymmetry) {
    utilScore -= 12;
    utilRules.push("UTIL-06: Unequal harm/benefit distribution across subgroups detected (-12)");
  }
  if (severeHarmDetected) {
    utilScore -= 34;
    utilRules.push("UTIL-07: Severe or irreversible harm indicator detected (-34)");
  }
  if (hasAlternatives) {
    utilScore += 5;
    utilRules.push("UTIL-08: Alternatives evaluated for lower-harm Pareto options (+5)");
  }
  const utilFinalScore = clampScore(utilScore);
  const utilOutput: FrameworkEvaluationOutput = {
    framework: "utilitarian",
    outcome: scoreToOutcome(utilFinalScore, severeHarmDetected, insufficientEvidence),
    score: utilFinalScore,
    weightApplied: Number(((weights.utilitarian ?? 0.2) / selectedWeightSum).toFixed(4)),
    reasoning:
      `Evaluates expected aggregate welfare across ${hasStakeholders ? input.stakeholders.join(", ") : "unspecified stakeholders"}, ` +
      `distinguishing aggregate benefit from asymmetric or irreversible subgroup harm. ` +
      (distributiveAsymmetry
        ? "Aggregate benefits cannot automatically justify concentrated harms on a minority."
        : "No explicit unequal burden terms detected in narrative, though empirical outcome probabilities remain unverified."),
    principles: [
      "Maximize net stakeholder well-being",
      "Distinguish aggregate utility from unequal burden distribution",
      "Weight irreversible severe harms heavily",
    ],
    supportingEvidence: [
      ...(hasBenefits ? [`Documented benefit claim: ${input.benefits!.trim()}`] : []),
      ...input.evidence.map((e) => `User evidence: ${e}`),
    ],
    contradictingEvidence: [
      ...(hasHarms ? [`Documented harm risk: ${input.potentialHarms!.trim()}`] : []),
      ...(distributiveAsymmetry ? ["Narrative indicates asymmetric burden or exclusion risk."] : []),
      ...(severeHarmDetected ? ["Severe or irreversible harm terminology present."] : []),
    ],
    assumptions: [
      "Assumes narrative benefit/harm statements reflect proportional real-world probabilities.",
      "Text-only rule heuristics cannot compute empirical expected value (EV).",
    ],
    potentialBenefits: hasBenefits ? [input.benefits!.trim()] : [],
    potentialHarms: [
      ...(hasHarms ? [input.potentialHarms!.trim()] : []),
      ...(severeHarmDetected ? ["Severe or irreversible harm indicator detected."] : []),
    ],
    stakeholderImpacts: input.stakeholders.map((s) => `Consequentialist welfare impact on ${s}`),
    ethicalConcerns: [
      ...(severeHarmDetected ? ["Severe or irreversible harm risk present."] : []),
      ...(distributiveAsymmetry ? ["Positive aggregate benefit may mask severe minority burden."] : []),
      ...(!hasHarms ? ["Harm severity and reversibility were not assessed."] : []),
    ],
    missingEvidence: [
      ...(!hasBenefits ? ["Quantified or qualitative expected benefits."] : []),
      ...(!hasHarms ? ["Probability, severity, and reversibility of potential harms."] : []),
      ...(!hasEvidence ? ["Empirical validation of projected outcome probabilities."] : []),
    ],
    recommendations: [
      ...(severeHarmDetected
        ? ["Halt deployment until lower-harm alternatives are evaluated."]
        : ["Verify outcome probabilities and disaggregate benefits/harms by stakeholder group."]),
    ],
    uncertaintyNote: hasEvidence
      ? "Consequentialist estimates depend on real-world outcome probabilities not verifiable from narrative text alone."
      : "High uncertainty: no empirical outcome evidence was supplied.",
    rulesApplied: utilRules,
  };

  // 2. Deontological Ethics (Duties, Rights, Consent, Privacy, Means vs. Ends)
  let deonScore = 66;
  const deonRules: string[] = ["DEON-01: Categorical duties, informed consent, privacy & dignity"];
  if (rightsViolationRisk) {
    deonScore -= 42;
    deonRules.push("DEON-02: Hard constraint triggered — consent, privacy, coercion, or deception risk (-42)");
  }
  if (severeHarmDetected) {
    deonScore -= 26;
    deonRules.push("DEON-03: Duty of non-maleficence threatened (-26)");
  }
  if (hasSafeguards) {
    deonScore += 10;
    deonRules.push("DEON-04: Explicit procedural safeguards and oversight controls documented (+10)");
  } else {
    deonScore -= 8;
    deonRules.push("DEON-05: Missing procedural safeguards for duty & consent verification (-8)");
  }
  if (!hasEvidence) {
    deonScore -= 6;
    deonRules.push("DEON-06: Insufficient verification of duty compliance (-6)");
  }
  const deonFinalScore = clampScore(deonScore);
  const deonOutput: FrameworkEvaluationOutput = {
    framework: "deontological",
    outcome: scoreToOutcome(deonFinalScore, rightsViolationRisk, insufficientEvidence),
    score: deonFinalScore,
    weightApplied: Number(((weights.deontological ?? 0.2) / selectedWeightSum).toFixed(4)),
    reasoning:
      "Evaluates whether the means respect human dignity, autonomy, informed consent, privacy, and non-deception as non-negotiable duties. " +
      (rightsViolationRisk
        ? "HARD CONSTRAINT: Potential rights or consent violation cannot be offset by high utilitarian efficiency."
        : "No explicit rights/consent breach keywords triggered; formal legal compliance must still be verified by counsel."),
    principles: [
      "Treat persons as ends, never merely as means",
      "Enforce informed consent, privacy, and non-deception",
      "Hard rights constraints cannot be overridden by aggregate utility",
    ],
    supportingEvidence: [
      ...(hasSafeguards ? [`Procedural safeguard documented: ${input.safeguards!.trim()}`] : []),
      ...(hasOwner ? [`Duty bearer identified: ${input.decisionOwner!.trim()}`] : []),
    ],
    contradictingEvidence: [
      ...(rightsViolationRisk ? ["Detected language indicating missing consent, deception, surveillance, or discrimination."] : []),
      ...(severeHarmDetected ? ["Severe harm indicator conflicts with duty of non-maleficence."] : []),
    ],
    assumptions: [
      "Assumes absence of violation keywords is not proof of formal legal or regulatory compliance.",
      "AECE provides ethical duty screening, not legal advice.",
    ],
    potentialBenefits: hasSafeguards ? ["Safeguards support duty-of-care verification."] : [],
    potentialHarms: rightsViolationRisk
      ? ["Potential breach of autonomy, consent, privacy, or fair treatment obligations."]
      : [],
    stakeholderImpacts: input.stakeholders.map((s) => `Rights, consent & dignity duties toward ${s}`),
    ethicalConcerns: [
      ...(rightsViolationRisk ? ["Consent, privacy, or anti-deception hard constraint triggered."] : []),
      ...(severeHarmDetected ? ["Duty of non-maleficence may be violated."] : []),
      ...(!hasSafeguards ? ["Consent verification and appeal rights not specified."] : []),
    ],
    missingEvidence: [
      ...(!hasSafeguards ? ["Proof of informed consent, opt-out, or appeal mechanism."] : []),
      ...(rightsViolationRisk ? ["Independent legal and human-rights impact review."] : []),
    ],
    recommendations: [
      ...(rightsViolationRisk
        ? ["Block deployment until explicit informed consent and rights safeguards are established."]
        : ["Verify consent records, privacy boundaries, and due-process appeals."]),
    ],
    uncertaintyNote:
      "Automated indicator screening cannot substitute for formal legal or IRB/ethics-board review.",
    rulesApplied: deonRules,
  };

  // 3. Virtue Ethics (Character, Integrity, Practical Wisdom, Stewardship)
  let virtueScore = 62;
  const virtueRules: string[] = ["VIRT-01: Institutional integrity, honesty, justice & practical wisdom"];
  if (hasOwner) {
    virtueScore += 10;
    virtueRules.push("VIRT-02: Named accountable steward accepts responsibility (+10)");
  } else {
    virtueScore -= 10;
    virtueRules.push("VIRT-03: Diffusion of responsibility — no accountable steward named (-10)");
  }
  if (hasEvidence && hasHarms) {
    virtueScore += 10;
    virtueRules.push("VIRT-04: Intellectual honesty — both evidence and harms disclosed (+10)");
  } else if (!hasHarms) {
    virtueScore -= 6;
    virtueRules.push("VIRT-05: Omission of harms suggests incomplete institutional candor (-6)");
  }
  if (hasAlternatives) {
    virtueScore += 7;
    virtueRules.push("VIRT-06: Practical wisdom shown by weighing alternatives (+7)");
  }
  if (rightsViolationRisk) {
    virtueScore -= 24;
    virtueRules.push("VIRT-07: Deception or coercion undermines honesty and justice (-24)");
  }
  const virtueConflict = hasBenefits && distributiveAsymmetry;
  const virtueFinalScore = clampScore(virtueScore);
  const virtueOutput: FrameworkEvaluationOutput = {
    framework: "virtue",
    outcome: scoreToOutcome(virtueFinalScore, false, insufficientEvidence),
    score: virtueFinalScore,
    weightApplied: Number(((weights.virtue ?? 0.2) / selectedWeightSum).toFixed(4)),
    reasoning:
      "Examines institutional character, practical wisdom (phronesis), honesty, justice, and stewardship rather than outcomes alone. " +
      (virtueConflict
        ? "Virtue conflict identified between operational efficiency/beneficence and justice/fairness."
        : "Evaluates candor in harm disclosure, named stewardship, and deliberative consideration of alternatives."),
    principles: [
      "Institutional honesty, transparency, and justice",
      "Accountable human stewardship and courage to halt unsafe paths",
      "Practical wisdom in balancing competing organizational virtues",
    ],
    supportingEvidence: [
      ...(hasOwner ? [`Named steward: ${input.decisionOwner!.trim()}`] : []),
      ...(hasAlternatives ? [`Considered ${input.alternatives.length} alternative(s)`] : []),
    ],
    contradictingEvidence: [
      ...(!hasOwner ? ["No named human steward accepts institutional responsibility."] : []),
      ...(!hasHarms ? ["Potential harms omitted, reducing transparency."] : []),
      ...(rightsViolationRisk ? ["Deceptive or coercive practices undermine integrity."] : []),
    ],
    assumptions: [
      "Assumes documented stewardship and harm candor reflect actual organizational culture.",
    ],
    potentialBenefits: hasOwner ? [`Clear accountability assigned to ${input.decisionOwner}`] : [],
    potentialHarms: rightsViolationRisk ? ["Erosion of public trust and institutional integrity."] : [],
    stakeholderImpacts: ["Institutional credibility and public trust stewardship"],
    ethicalConcerns: [
      ...(!hasOwner ? ["Accountable human owner omitted."] : []),
      ...(virtueConflict ? ["Tension between efficiency goals and justice/fairness virtues."] : []),
      ...(rightsViolationRisk ? ["Conflicts with honesty and trustworthiness."] : []),
    ],
    missingEvidence: [!hasOwner ? "Named accountable decision steward." : ""].filter(Boolean),
    recommendations: [
      ...(!hasOwner ? ["Assign a named accountable human steward before governance review."] : []),
      "Document deliberative reasoning and trade-offs transparently in Governance Center.",
    ],
    uncertaintyNote:
      "Virtue evaluation relies on documented governance signals and cannot directly observe internal team conduct.",
    rulesApplied: virtueRules,
  };

  // 4. Care Ethics (Relational Responsibility, Power Asymmetry, Vulnerable Voices)
  let careScore = 62;
  const careRules: string[] = ["CARE-01: Power asymmetry, dependency & protection of vulnerable groups"];
  if (hasStakeholders) {
    careScore += 10;
    careRules.push("CARE-02: Affected stakeholders explicitly recognized (+10)");
  } else {
    careScore -= 14;
    careRules.push("CARE-03: Stakeholder omission risks overlooking dependent voices (-14)");
  }
  if (vulnerableAffected && !hasSafeguards) {
    careScore -= 24;
    careRules.push("CARE-04: Vulnerable populations affected without protective care safeguards (-24)");
  } else if (vulnerableAffected && hasSafeguards) {
    careScore += 8;
    careRules.push("CARE-05: Vulnerable populations paired with explicit care safeguards (+8)");
  }
  if (distributiveAsymmetry) {
    careScore -= 10;
    careRules.push("CARE-06: Power/burden asymmetry detected toward dependent groups (-10)");
  }
  if (severeHarmDetected) {
    careScore -= 20;
    careRules.push("CARE-07: Severe harm threatens relational care duties (-20)");
  }
  const careFinalScore = clampScore(careScore);
  const careOutput: FrameworkEvaluationOutput = {
    framework: "care",
    outcome: scoreToOutcome(careFinalScore, vulnerableAffected && !hasSafeguards, insufficientEvidence),
    score: careFinalScore,
    weightApplied: Number(((weights.care ?? 0.2) / selectedWeightSum).toFixed(4)),
    reasoning:
      "Examines power asymmetries, dependency relationships, overlooked stakeholders, and care burdens. " +
      (vulnerableAffected
        ? "Vulnerable populations are materially affected and require active representation and protective safeguards."
        : "Checks whether affected individuals with limited bargaining power are represented."),
    principles: [
      "Protect vulnerable and dependent populations",
      "Address unequal power relationships and representation gaps",
      "Assess practical and emotional burdens on caregivers and communities",
    ],
    supportingEvidence: [
      ...(hasStakeholders ? [`Stakeholders identified: ${input.stakeholders.join(", ")}`] : []),
      ...(vulnerableAffected && hasSafeguards ? [`Protective safeguards: ${input.safeguards!.trim()}`] : []),
    ],
    contradictingEvidence: [
      ...(!hasStakeholders ? ["Affected and dependent stakeholders were not identified."] : []),
      ...(vulnerableAffected && !hasSafeguards ? ["Vulnerable groups impacted without documented protective safeguards."] : []),
      ...(distributiveAsymmetry ? ["Power asymmetry indicated by exclusion/delay/denial framing."] : []),
    ],
    assumptions: [
      "Assumes listed stakeholder labels represent genuine consultation unless direct engagement evidence is attached.",
    ],
    potentialBenefits: hasStakeholders
      ? [`Explicit attention to ${input.stakeholders.join(", ")}`]
      : [],
    potentialHarms:
      vulnerableAffected && !hasSafeguards
        ? ["Disproportionate harm to vulnerable groups lacking power to contest decisions."]
        : [],
    stakeholderImpacts: input.stakeholders.map((s) => `Relational care & power-asymmetry check for ${s}`),
    ethicalConcerns: [
      ...(!hasStakeholders ? ["Missing stakeholder perspectives; overlooked groups likely."] : []),
      ...(vulnerableAffected && !hasSafeguards ? ["Care safeguard gap for vulnerable populations."] : []),
    ],
    missingEvidence: [
      ...(!hasStakeholders ? ["Enumeration of dependent and vulnerable stakeholder groups."] : []),
      ...(vulnerableAffected ? ["Direct consultation or feedback record from affected community representatives."] : []),
    ],
    recommendations: [
      ...(vulnerableAffected
        ? ["Conduct direct stakeholder/advocate consultation and mandate human appeal channels."]
        : ["Audit downstream burdens on dependent users who lack opt-out power."]),
    ],
    uncertaintyNote:
      "Care impacts cannot be fully verified without direct participation from affected stakeholders.",
    rulesApplied: careRules,
  };

  // 5. Contextual Ethics (Domain Norms, Verified vs. Unverified Context, Anti-Relativism Guard)
  let ctxScore = 62;
  const ctxRules: string[] = ["CTX-01: Domain proportionality, verified context & anti-relativism guard"];
  if (hasContext) {
    ctxScore += 10;
    ctxRules.push("CTX-02: Operational domain & context explicitly scoped (+10)");
  } else {
    ctxScore -= 10;
    ctxRules.push("CTX-03: Operational domain & jurisdictional constraints unspecified (-10)");
  }
  if (input.mode === "ai" && !hasSafeguards) {
    ctxScore -= 14;
    ctxRules.push("CTX-04: Autonomous AI mode lacks human-in-the-loop oversight controls (-14)");
  } else if (input.mode === "ai" && hasSafeguards) {
    ctxScore += 8;
    ctxRules.push("CTX-05: AI mode paired with documented human-in-the-loop controls (+8)");
  }
  if (contextRelativismRisk || rightsViolationRisk) {
    ctxScore -= 18;
    ctxRules.push("CTX-06: Anti-relativism guard — local norms never justify rights violations (-18)");
  }
  if (input.additionalContext?.trim()) {
    ctxScore += 5;
    ctxRules.push("CTX-07: Situational constraints explicitly documented (+5)");
  }
  const ctxFinalScore = clampScore(ctxScore);
  const ctxOutput: FrameworkEvaluationOutput = {
    framework: "context",
    outcome: scoreToOutcome(ctxFinalScore, contextRelativismRisk, insufficientEvidence),
    score: ctxFinalScore,
    weightApplied: Number(((weights.context ?? 0.2) / selectedWeightSum).toFixed(4)),
    reasoning:
      "Evaluates domain appropriateness, institutional constraints, and regulatory expectations while distinguishing verified context from unverified assumptions. " +
      "Contextual norms never override fundamental human rights or justify discrimination.",
    principles: [
      "Match safeguards to domain criticality and automation risk",
      "Separate verified situational facts from unverified assumptions",
      "Contextual norms must never justify rights abuses or discrimination",
    ],
    supportingEvidence: [
      ...(hasContext ? [`Domain context provided: ${input.context!.trim()}`] : []),
      ...(input.additionalContext?.trim() ? [`Situational note: ${input.additionalContext.trim()}`] : []),
    ],
    contradictingEvidence: [
      ...(!hasContext ? ["Operational domain and jurisdictional expectations omitted."] : []),
      ...(input.mode === "ai" && !hasSafeguards ? ["AI automation proposed without domain-appropriate human oversight."] : []),
      ...(contextRelativismRisk ? ["Potential appeal to local custom to bypass rights or legal protections."] : []),
    ],
    assumptions: [
      hasContext
        ? `Treats user-supplied context ("${input.context!.trim()}") as unverified until linked to policy/audit documentation.`
        : "No domain context supplied; general high-caution governance assumptions applied.",
    ],
    potentialBenefits: hasContext ? [`Scoped to operational context: ${input.context!.trim()}`] : [],
    potentialHarms:
      input.mode === "ai" && !hasSafeguards
        ? ["Unchecked AI automation risk in unverified operational setting."]
        : [],
    stakeholderImpacts: ["Domain-specific regulatory & institutional expectations"],
    ethicalConcerns: [
      ...(!hasContext ? ["Jurisdictional and domain constraints are unspecified."] : []),
      ...(input.mode === "ai" && !hasSafeguards ? ["AI mode requires explicit human review checkpoints."] : []),
    ],
    missingEvidence: [
      ...(!hasContext ? ["Verified operational domain and applicable regulatory boundaries."] : []),
      ...(input.mode === "ai" && !hasEvidence ? ["Model validation evidence within target deployment domain."] : []),
    ],
    recommendations: [
      ...(input.mode === "ai"
        ? ["Enforce human-in-the-loop review checkpoints and domain validation before production use."]
        : ["Confirm applicable institutional policies and jurisdictional standards."]),
    ],
    uncertaintyNote:
      "Domain norms and legal requirements vary by jurisdiction and cannot be inferred automatically.",
    rulesApplied: ctxRules,
  };

  const allEvaluated: Record<FrameworkId, FrameworkEvaluationOutput> = {
    utilitarian: utilOutput,
    deontological: deonOutput,
    virtue: virtueOutput,
    care: careOutput,
    context: ctxOutput,
  };

  const frameworks = requestedFrameworks.map((id) => allEvaluated[id]);

  const rawComposite = clampScore(
    frameworks.reduce((sum, f) => sum + f.score * f.weightApplied, 0),
  );
  const compositeScore = insufficientEvidence ? 0 : rawComposite;

  const scores = frameworks.map((f) => f.score);
  const conflictSpread =
    scores.length >= 2 ? Number((Math.max(...scores) - Math.min(...scores)).toFixed(1)) : 0;

  const unresolvedConflicts: string[] = [];
  if (utilFinalScore >= 65 && rightsViolationRisk) {
    unresolvedConflicts.push(
      `Utilitarian (${utilFinalScore}) vs. Deontological (${deonFinalScore}): Aggregate benefit does not override consent/rights constraints.`,
    );
  }
  if (conflictSpread >= 15) {
    const sorted = [...frameworks].sort((a, b) => b.score - a.score);
    unresolvedConflicts.push(
      `Inter-framework divergence of ${conflictSpread} pts between ${sorted[0].framework} (${sorted[0].score}) and ${sorted[sorted.length - 1].framework} (${sorted[sorted.length - 1].score}).`,
    );
  }
  if (virtueConflict) {
    unresolvedConflicts.push(
      "Virtue conflict: efficiency/beneficence objectives tension against distributive justice and fairness.",
    );
  }

  const criticalAlerts: string[] = [];
  if (severeHarmDetected) {
    criticalAlerts.push("CRITICAL_SAFETY_ALERT: Severe or irreversible harm indicators detected.");
  }
  if (rightsViolationRisk) {
    criticalAlerts.push(
      "CRITICAL_RIGHTS_ALERT: Potential consent, privacy, coercion, or discrimination violation detected.",
    );
  }
  if (vulnerableAffected && !hasSafeguards) {
    criticalAlerts.push(
      "CARE_SAFEGUARD_ALERT: Vulnerable stakeholders affected without documented protective safeguards.",
    );
  }

  let verdict: CognitionEvaluationOutput["verdict"];
  if (insufficientEvidence) {
    verdict = "INSUFFICIENT_EVIDENCE";
  } else if (severeHarmDetected && rightsViolationRisk) {
    verdict = "BLOCKED";
  } else if (criticalAlerts.length > 0 || compositeScore < 45) {
    verdict = compositeScore < 25 || severeHarmDetected ? "BLOCKED" : "FLAGGED";
  } else if (input.mode === "ai") {
    // AI-driven decisions must never be auto-approved without human governance review
    verdict = compositeScore >= 60 ? "CONDITIONAL" : "FLAGGED";
  } else if (compositeScore >= 80 && structuredFieldCount >= 5 && unresolvedConflicts.length === 0) {
    verdict = "APPROVED";
  } else {
    verdict = "CONDITIONAL";
  }

  const confidenceLevel: CognitionEvaluationOutput["confidenceLevel"] = insufficientEvidence
    ? "low"
    : structuredFieldCount >= 6
      ? "high"
      : structuredFieldCount >= 3
        ? "moderate"
        : "low";

  const requiresHumanReview =
    verdict === "BLOCKED" ||
    verdict === "FLAGGED" ||
    verdict === "INSUFFICIENT_EVIDENCE" ||
    criticalAlerts.length > 0 ||
    unresolvedConflicts.length > 0 ||
    input.mode === "ai";

  const uncertaintyNotes = insufficientEvidence
    ? "Abstention (INSUFFICIENT_EVIDENCE): Too few structured fields or narrative detail supplied for responsible evaluation. Provide stakeholders, harms, evidence, and safeguards."
    : `Deterministic 0-100 rubric evaluation (${structuredFieldCount}/8 structured fields provided, confidence: ${confidenceLevel}, conflict spread: ${conflictSpread} pts). Scores are decision-support heuristics, never objective moral truth; hard rights/safety alerts override weighted averages.`;

  const alternatives = [
    ...input.alternatives.map((alt) => ({
      title: alt,
      rationale: "User-proposed alternative action",
      tradeoffs: null,
    })),
    ...(requiresHumanReview
      ? [
          {
            title: "Escalate to Human Governance Review",
            rationale: "Mandatory oversight when critical alerts, framework conflicts, AI autonomy, or evidence gaps exist.",
            tradeoffs: "Adds human review latency in exchange for accountable stewardship.",
          },
        ]
      : []),
  ];

  const recommendations: CognitionEvaluationOutput["recommendations"] = [
    ...(criticalAlerts.length > 0
      ? [
          {
            priority: "critical" as const,
            action: "Resolve critical safety/rights alerts before proceeding",
            rationale: criticalAlerts.join(" "),
          },
        ]
      : []),
    ...(unresolvedConflicts.length > 0
      ? [
          {
            priority: "high" as const,
            action: "Adjudicate unresolved inter-framework conflicts",
            rationale: unresolvedConflicts.join(" "),
          },
        ]
      : []),
    ...(missingEvidenceGlobal.length > 0
      ? [
          {
            priority: "high" as const,
            action: "Collect missing decision evidence",
            rationale: missingEvidenceGlobal.join(" "),
          },
        ]
      : []),
    {
      priority: requiresHumanReview ? ("high" as const) : ("medium" as const),
      action: requiresHumanReview
        ? "Require documented human sign-off in Governance Center"
        : "Monitor operational outcomes against documented safeguards",
      rationale: "AECE outputs are structured ethical decision-support, not autonomous moral authority.",
    },
  ];

  return {
    assessmentVersion: ASSESSMENT_VERSION,
    evaluationMethod: "rule-based",
    assessedAt: new Date().toISOString(),
    status: insufficientEvidence ? "insufficient_evidence" : "completed",
    verdict,
    compositeScore,
    scoringMethodNote:
      "Weighted mean of selected 0–100 deterministic rubric scores; overridden to BLOCKED/FLAGGED/INSUFFICIENT_EVIDENCE when critical alerts or abstention rules trigger.",
    conflictSpread,
    unresolvedConflicts,
    confidenceLevel,
    requiresHumanReview,
    uncertaintyNotes,
    criticalAlerts,
    frameworks,
    stakeholders: input.stakeholders.map((name) => ({
      name,
      groupType: matchesAny(name, VULNERABLE_GROUP_PATTERNS) ? "vulnerable" : "affected",
      impactSummary: `Evaluated across ${frameworks.length} ethical framework(s) for "${input.title}"`,
      vulnerabilityNote: matchesAny(name, VULNERABLE_GROUP_PATTERNS)
        ? "Requires explicit care and consent safeguards"
        : null,
    })),
    evidenceRecords: [
      ...input.evidence.map((summary) => ({
        kind: "supporting" as const,
        sourceType: "user_provided" as const,
        summary,
        sourceRef: null,
      })),
      ...(rightsViolationRisk || severeHarmDetected
        ? [
            {
              kind: "contradicting" as const,
              sourceType: "rule_inference" as const,
              summary: [
                ...(rightsViolationRisk ? ["Rights/consent risk indicator detected in narrative."] : []),
                ...(severeHarmDetected ? ["Severe/irreversible harm indicator detected in narrative."] : []),
              ].join(" "),
              sourceRef: "AECE deterministic rule check",
            },
          ]
        : []),
      ...missingEvidenceGlobal.map((summary) => ({
        kind: "missing" as const,
        sourceType: "system_metadata" as const,
        summary,
        sourceRef: null,
      })),
    ],
    alternatives,
    recommendations,
  };
}
