export type DivisionStatus = "foundation" | "planned";

export interface PlatformDivision {
  id:
    | "cognition"
    | "fairness"
    | "risk"
    | "explainability"
    | "simulation"
    | "governance";
  name: string;
  description: string;
  status: DivisionStatus;
}

export const PLATFORM_DIVISIONS: readonly PlatformDivision[] = [
  {
    id: "cognition",
    name: "Cognition Lab",
    description: "Multi-framework ethical reasoning and structured decision-support analysis.",
    status: "foundation",
  },
  {
    id: "fairness",
    name: "Fairness Lab",
    description: "Dataset profiling and demographic/group fairness evaluation.",
    status: "foundation",
  },
  {
    id: "risk",
    name: "Risk Intelligence",
    description: "Methodology-backed multi-category ethical, safety, privacy, and societal risk analysis.",
    status: "foundation",
  },
  {
    id: "explainability",
    name: "Explainability Lab",
    description: "Evidence explorer, framework comparisons, and reasoning traces.",
    status: "foundation",
  },
  {
    id: "simulation",
    name: "Simulation Lab",
    description: "Controlled, reproducible multi-agent ethical scenario simulations.",
    status: "foundation",
  },
  {
    id: "governance",
    name: "Governance Center",
    description: "Human review workflows, overrides, policy versioning, and audit logging.",
    status: "foundation",
  },
] as const;
