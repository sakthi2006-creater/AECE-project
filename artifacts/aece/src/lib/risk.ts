export type MitigationStatus = "OPEN" | "IN_PROGRESS" | "MITIGATED";
export type RiskSeverityBand = "LOW" | "MODERATE" | "HIGH" | "CRITICAL" | "SEVERE_LOW_PROBABILITY";
export type NistRmfFunction = "GOVERN" | "MAP" | "MEASURE" | "MANAGE";

export const LIKELIHOOD_ANCHORS: Array<{ level: number; label: string; guidance: string }> = [
  { level: 1, label: "Rare", guidance: "< 5% expected occurrence over lifecycle" },
  { level: 2, label: "Unlikely", guidance: "5% – 20% occurrence probability" },
  { level: 3, label: "Possible", guidance: "20% – 50% occurrence probability" },
  { level: 4, label: "Likely", guidance: "50% – 80% occurrence probability" },
  { level: 5, label: "Almost Certain", guidance: "> 80% expected occurrence" },
];

export const IMPACT_ANCHORS: Array<{ level: number; label: string; guidance: string }> = [
  { level: 1, label: "Negligible", guidance: "Temporary inconvenience; trivially reversible" },
  { level: 2, label: "Minor", guidance: "Limited service degradation; reversible" },
  { level: 3, label: "Moderate", guidance: "Material harm or compliance concern; remediable" },
  { level: 4, label: "Major", guidance: "Serious harm, discrimination, or systemic failure" },
  { level: 5, label: "Catastrophic", guidance: "Irreversible life/safety harm or severe rights violation" },
];

export const RISK_METHODOLOGY_NOTE =
  "Risk Score = Likelihood × Impact (1–25 scale) is an operational prioritization heuristic, not a universal scientific probability of harm. Catastrophic low-probability events (Impact = 5) are elevated explicitly regardless of low likelihood.";

export interface RiskItemRecord {
  id: string;
  title: string;
  category: string;
  nistFunction: NistRmfFunction;
  owner: string;
  evidenceRef: string;
  inherentLikelihood: number;
  inherentImpact: number;
  residualLikelihood: number;
  residualImpact: number;
  mitigation: string;
  status: MitigationStatus;
  reviewDate: string;
  history: string[];
}

export function computeRiskScore(likelihood: number, impact: number): number {
  const l = Math.max(1, Math.min(5, Math.round(likelihood)));
  const i = Math.max(1, Math.min(5, Math.round(impact)));
  return l * i;
}

export function classifyRiskSeverity(likelihood: number, impact: number): RiskSeverityBand {
  const l = Math.max(1, Math.min(5, Math.round(likelihood)));
  const i = Math.max(1, Math.min(5, Math.round(impact)));
  const score = l * i;

  // Never hide catastrophic low-probability risks behind low L*I multiplication
  if (i === 5 && l <= 2) return "SEVERE_LOW_PROBABILITY";
  if (score >= 16 || (i === 5 && l >= 3)) return "CRITICAL";
  if (score >= 10) return "HIGH";
  if (score >= 5) return "MODERATE";
  return "LOW";
}
