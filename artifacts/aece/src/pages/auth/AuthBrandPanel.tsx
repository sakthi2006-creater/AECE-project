import { Database, FileText, Layers, Lock, Search, ShieldCheck, WifiOff } from "lucide-react";
import { EthicalIntelligenceNetwork } from "@/components/aece";

const PIPELINE = [
  { label: "5 Ethical Frameworks", icon: Layers, border: "border-violet-500/45 bg-violet-500/10 text-violet-200" },
  { label: "Evidence", icon: FileText, border: "border-sky-500/45 bg-sky-500/10 text-sky-200" },
  { label: "Decision Intelligence", icon: Layers, border: "border-blue-500/45 bg-blue-500/10 text-blue-200" },
  { label: "Explainability", icon: Search, border: "border-cyan-500/45 bg-cyan-500/10 text-cyan-200" },
  { label: "Accountability", icon: ShieldCheck, border: "border-emerald-500/45 bg-emerald-500/10 text-emerald-200" },
];

export function AuthBrandPanel() {
  return (
    <div className="hidden lg:flex flex-col justify-between p-9 xl:p-11 relative overflow-hidden">
      {/* Top Brand Header */}
      <div className="relative z-10 space-y-5 max-w-2xl">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500/25 via-cyan-500/20 to-violet-500/25 border border-cyan-400/40 flex items-center justify-center shadow-[0_0_28px_-6px_rgba(34,211,238,0.6)]">
              <span className="font-display text-base font-bold text-white">Æ</span>
            </div>
            <div>
              <p className="font-display text-base font-bold tracking-tight text-white">
                AECE <span className="text-cyan-400">2.0</span>
              </p>
              <p className="text-[11px] font-mono text-slate-400">
                Autonomous Ethical Cognition Engine
              </p>
            </div>
          </div>

          <div className="h-5 w-px bg-white/10 hidden sm:block" />

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.04] border border-white/10 text-[10px] font-mono tracking-[0.12em] text-slate-300">
            <Layers className="w-3 h-3 text-cyan-400" />
            AI ETHICS · EVALUATION · GOVERNANCE
          </span>
        </div>

        <div className="space-y-2.5 pt-1">
          <div className="flex items-center gap-2.5">
            <span className="w-5 h-px bg-gradient-to-r from-cyan-400 to-violet-400" />
            <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-violet-300">
              Intelligence Must Be Accountable
            </p>
          </div>
          <h1 className="text-3xl xl:text-[38px] font-bold tracking-tight text-white leading-[1.12]">
            Explainable ethical intelligence
            <br />
            for <span className="text-cyan-400">human</span> and{" "}
            <span className="bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
              AI
            </span>{" "}
            decisions.
          </h1>
          <p className="text-[13px] text-slate-300/85 leading-relaxed max-w-xl">
            Evaluate high-stakes decisions using five normative frameworks, grounded in evidence,
            assessed for fairness and risk, and governed with{" "}
            <strong className="text-white font-semibold">full explainability</strong> and
            accountability — in a{" "}
            <strong className="text-white font-semibold">local-first research workspace</strong>.
          </p>
        </div>
      </div>

      {/* Centerpiece Animated Ethical Intelligence Network */}
      <div className="relative z-10 my-2">
        <EthicalIntelligenceNetwork />
      </div>

      {/* Bottom Pipeline Strip & Local-First Privacy Footer */}
      <div className="relative z-10 space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {PIPELINE.map((stage, idx) => {
            const Icon = stage.icon;
            return (
              <div key={stage.label} className="inline-flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium backdrop-blur-sm ${stage.border}`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{stage.label}</span>
                </span>
                {idx < PIPELINE.length - 1 && (
                  <span className="text-cyan-400/70 text-xs font-mono">→</span>
                )}
              </div>
            );
          })}
        </div>

        <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-5 text-[11px] font-mono text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-cyan-400" />
            Local-First (SQLite)
          </span>
          <span className="text-white/15">|</span>
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-emerald-400" />
            Privacy by Design
          </span>
          <span className="text-white/15">|</span>
          <span className="inline-flex items-center gap-1.5">
            <WifiOff className="w-3.5 h-3.5 text-violet-400" />
            Zero Cloud Leakage
          </span>
        </div>
      </div>
    </div>
  );
}
