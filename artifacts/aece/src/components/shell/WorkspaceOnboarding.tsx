import { useEffect, useState } from "react";
import { BrainCircuit, CheckCircle2, Cpu, ShieldCheck } from "lucide-react";
import { EthicalIntelligenceNetwork } from "@/components/aece";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const ONBOARDING_STORAGE_KEY = "aece_onboarding_completed_v2";

const STEPS = [
  {
    title: "1. Workspace & Accountable Governance",
    description:
      "Every evaluation, AI system record, dataset profile, and governance override is scoped to your active workspace with role-based access control and an immutable audit trail.",
    icon: ShieldCheck,
    highlights: [
      "Isolated multi-workspace SQLite persistence",
      "Role-based permissions (Owner, Administrator, Analyst, Reviewer, Viewer)",
      "Human-in-the-loop governance overrides with required justification",
    ],
  },
  {
    title: "2. Five-Framework Ethical Intelligence",
    description:
      "AECE 2.0 synthesizes Utilitarian, Deontological, Virtue, Care, and Contextual reasoning across six specialized divisions.",
    icon: BrainCircuit,
    highlights: [
      "Cognition Lab, AI Registry, Fairness Lab, Risk Intelligence, Explainability, Simulation",
      "Demographic parity dataset profiling & 5×5 operational risk matrix",
      "Traceable reasoning timelines & conflict disagreement telemetry",
    ],
  },
  {
    title: "3. Local-First AI & Zero-Fabrication",
    description:
      "AECE prioritizes local Ollama inference and never transmits workspace scenarios to external cloud APIs by default. Unavailable capabilities are always disclosed honestly.",
    icon: Cpu,
    highlights: [
      "Local Ollama integration with deterministic rule-based fallback",
      "Press ⌘K (or Ctrl+K) anywhere to jump across divisions",
      "Zero synthetic metrics or simulated outcomes when runners are offline",
    ],
  },
];

export function WorkspaceOnboarding() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    try {
      const done = window.localStorage.getItem(ONBOARDING_STORAGE_KEY);
      if (!done) {
        setOpen(true);
      }
    } catch {
      // ignore storage errors
    }

    const handleOpen = () => {
      setStep(0);
      setOpen(true);
    };
    window.addEventListener("aece:open-onboarding", handleOpen);
    return () => window.removeEventListener("aece:open-onboarding", handleOpen);
  }, []);

  const complete = () => {
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, "1");
    } catch {
      // ignore
    }
    setOpen(false);
  };

  const current = STEPS[step];
  const Icon = current.icon;

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : complete())}>
      <DialogContent className="sm:max-w-xl aece-glow-panel text-white p-0 overflow-hidden border-0">
        <div className="p-6 space-y-5 relative">
          <DialogHeader className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-cyan-400">
                AECE 2.0 Workspace Orientation
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Step {step + 1} of {STEPS.length}
              </span>
            </div>
            <DialogTitle className="font-display text-xl flex items-center gap-2.5 text-white">
              <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500/25 to-violet-500/25 border border-cyan-400/40 flex items-center justify-center text-cyan-300">
                <Icon className="w-4 h-4" />
              </span>
              {current.title}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-300/85 leading-relaxed">
              {current.description}
            </DialogDescription>
          </DialogHeader>

          {step === 1 && (
            <div className="py-1 px-3 rounded-xl bg-[#060913]/80 border border-white/10">
              <EthicalIntelligenceNetwork compact />
            </div>
          )}

          <div className="space-y-2 rounded-xl bg-white/[0.04] border border-white/10 p-4">
            {current.highlights.map((item) => (
              <div key={item} className="flex items-start gap-2.5 text-xs text-slate-200">
                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/10">
            <div className="flex items-center gap-1.5">
              {STEPS.map((s, idx) => (
                <button
                  key={s.title}
                  type="button"
                  aria-label={`Go to step ${idx + 1}`}
                  onClick={() => setStep(idx)}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === step
                      ? "w-6 bg-gradient-to-r from-cyan-400 to-violet-400"
                      : "w-2 bg-white/15 hover:bg-white/30"
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={complete}>
                Skip
              </Button>
              {step < STEPS.length - 1 ? (
                <Button type="button" size="sm" onClick={() => setStep((s) => s + 1)}>
                  Next
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  className="bg-gradient-to-r from-cyan-400 via-blue-500 to-violet-500 text-white"
                  onClick={complete}
                >
                  Enter Platform
                </Button>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
