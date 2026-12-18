import { useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Mail,
  Rocket,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth/AuthContext";
import { AuthBrandPanel } from "./AuthBrandPanel";

function evaluatePasswordStrength(pw: string): {
  segments: number;
  label: string;
  color: string;
  textColor: string;
} {
  if (!pw) {
    return { segments: 0, label: "Awaiting passphrase", color: "bg-white/10", textColor: "text-slate-400" };
  }
  let score = 0;
  if (pw.length >= 8) score += 2;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;

  const segments = Math.min(6, Math.max(1, score));
  if (segments <= 2) return { segments, label: "Weak", color: "bg-red-500", textColor: "text-red-400" };
  if (segments <= 3) return { segments, label: "Fair", color: "bg-amber-400", textColor: "text-amber-400" };
  if (segments <= 5) return { segments, label: "Strong", color: "bg-emerald-400", textColor: "text-emerald-400" };
  return { segments: 6, label: "Research-Grade", color: "bg-cyan-400", textColor: "text-cyan-400" };
}

export function InitialOwnerSetup() {
  const { setupOwner } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [workspaceName, setWorkspaceName] = useState("AECE Governance Lab");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (displayName.trim().length < 2) {
      setError("Owner full name must be at least 2 characters.");
      return;
    }
    if (workspaceName.trim().length < 2) {
      setError("Workspace name must be at least 2 characters.");
      return;
    }
    if (password.length < 8) {
      setError("Passphrase must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passphrases do not match.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await setupOwner({
        email: email.trim(),
        displayName: displayName.trim(),
        password,
        workspaceName: workspaceName.trim() || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to initialize owner account.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#060913] text-foreground relative overflow-hidden">
      {/* Animated Atmospheric Background */}
      <div className="absolute inset-0 aece-aurora-bg pointer-events-none" />
      <div className="absolute inset-0 aece-grid-bg opacity-35 pointer-events-none" />

      <div className="lg:col-span-7 flex flex-col relative z-10">
        <AuthBrandPanel />
      </div>

      {/* Right Floating Glass Panel */}
      <div className="lg:col-span-5 flex items-center justify-center p-5 sm:p-8 xl:p-10 relative z-10">
        <div className="w-full max-w-[440px] space-y-5">
          {/* Mobile Brand Header */}
          <div className="flex lg:hidden items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500/30 to-violet-500/30 border border-cyan-400/40 flex items-center justify-center">
              <span className="font-mono text-xs font-bold text-white">Æ</span>
            </div>
            <span className="font-display text-sm font-semibold text-white">
              AECE <span className="text-cyan-400">2.0</span>
            </span>
          </div>

          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="aece-glow-panel p-6 sm:p-8 space-y-5"
          >
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.05] border border-cyan-400/30 text-[10px] font-mono uppercase tracking-[0.12em] text-cyan-300">
                <Rocket className="w-3 h-3 text-cyan-400" />
                Initial Platform Bootstrap
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-white">
                Create{" "}
                <span className="bg-gradient-to-r from-cyan-400 via-blue-400 to-violet-400 bg-clip-text text-transparent">
                  Governance Workspace
                </span>
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Establish the root workspace owner. All AI systems, evaluations, and audit records
                will be cryptographically scoped to this workspace.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-500/10 border border-red-500/35 text-xs text-red-300"
              >
                {error}
              </div>
            )}

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="setup-name" className="text-xs font-medium text-slate-200 block">
                  Owner Full Name <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="setup-name"
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Dr. Elena Vance"
                    className="aece-input pl-10 bg-[#070B16]/90 border-white/12 text-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="setup-email" className="text-xs font-medium text-slate-200 block">
                  Institutional / Work Email <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="setup-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="elena@aece.local"
                    className="aece-input pl-10 bg-[#070B16]/90 border-white/12 text-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="setup-ws" className="text-xs font-medium text-slate-200 block">
                  Workspace Name <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <Layers className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="setup-ws"
                    type="text"
                    required
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    placeholder="AECE Governance Lab"
                    className="aece-input pl-10 bg-[#070B16]/90 border-white/12 text-white"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="setup-pw" className="text-xs font-medium text-slate-200 block">
                  Passphrase <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="setup-pw"
                    type={showPw ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter a secure passphrase"
                    className="aece-input pl-10 pr-10 bg-[#070B16]/90 border-white/12 text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? "Hide passphrase" : "Show passphrase"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* 6-Segment Password Strength Bar */}
                <div className="flex items-center gap-3 pt-0.5">
                  <div className="flex-1 grid grid-cols-6 gap-1.5">
                    {[1, 2, 3, 4, 5, 6].map((seg) => (
                      <div
                        key={seg}
                        className={`h-1 rounded-full transition-all duration-300 ${
                          strength.segments >= seg ? strength.color : "bg-white/10"
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 shrink-0">
                    Strength: <span className={strength.textColor}>{strength.label}</span>
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="setup-pw2" className="text-xs font-medium text-slate-200 block">
                    Confirm Passphrase <span className="text-red-400">*</span>
                  </label>
                  {passwordsMatch && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400">
                      <CheckCircle2 className="w-3 h-3" /> Matched
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="setup-pw2"
                    type={showConfirmPw ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your passphrase"
                    className="aece-input pl-10 pr-10 bg-[#070B16]/90 border-white/12 text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPw((v) => !v)}
                    aria-label={showConfirmPw ? "Hide confirm passphrase" : "Show confirm passphrase"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <Button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-cyan-400 via-blue-500 to-violet-500 hover:from-cyan-300 hover:via-blue-400 hover:to-violet-400 shadow-[0_12px_32px_-8px_rgba(56,189,248,0.55)] transition-all"
            >
              {submitting ? "Initializing Workspace..." : "Initialize AECE Workspace"}
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
