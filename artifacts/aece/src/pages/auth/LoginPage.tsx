import { useState } from "react";
import { ArrowRight, Eye, EyeOff, KeyRound, Layers, Lock, Mail, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth/AuthContext";
import { AuthBrandPanel } from "./AuthBrandPanel";

export function LoginPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login({ email: email.trim(), password });
      } else {
        if (displayName.trim().length < 2) {
          setError("Display name must be at least 2 characters.");
          setSubmitting(false);
          return;
        }
        if (password.length < 8) {
          setError("Passphrase must be at least 8 characters.");
          setSubmitting(false);
          return;
        }
        if (password !== confirmPassword) {
          setError("Passphrases do not match.");
          setSubmitting(false);
          return;
        }
        await register({
          email: email.trim(),
          displayName: displayName.trim(),
          password,
          workspaceName: workspaceName.trim() || undefined,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#060913] text-foreground relative overflow-hidden">
      <div className="absolute inset-0 aece-aurora-bg pointer-events-none" />
      <div className="absolute inset-0 aece-grid-bg opacity-35 pointer-events-none" />

      <div className="lg:col-span-7 flex flex-col relative z-10">
        <AuthBrandPanel />
      </div>

      <div className="lg:col-span-5 flex items-center justify-center p-5 sm:p-8 xl:p-10 relative z-10">
        <div className="w-full max-w-[440px] space-y-5">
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
                <KeyRound className="w-3 h-3 text-cyan-400" />
                Workspace Authentication
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-white">
                {mode === "login" ? (
                  <>
                    Access{" "}
                    <span className="bg-gradient-to-r from-cyan-400 via-blue-400 to-violet-400 bg-clip-text text-transparent">
                      AECE Workspace
                    </span>
                  </>
                ) : (
                  <>
                    Register{" "}
                    <span className="bg-gradient-to-r from-cyan-400 via-blue-400 to-violet-400 bg-clip-text text-transparent">
                      Researcher Account
                    </span>
                  </>
                )}
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                {mode === "login"
                  ? "Sign in to access Cognition Lab, AI System Registry, and Governance."
                  : "Create an isolated researcher account and governance workspace."}
              </p>
            </div>

            <div className="inline-flex p-1 rounded-xl bg-[#070B16]/90 border border-white/10 w-full">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all ${
                  mode === "login"
                    ? "bg-white/10 text-white border border-white/15 shadow-xs"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                }}
                className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all ${
                  mode === "register"
                    ? "bg-white/10 text-white border border-white/15 shadow-xs"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Create Account
              </button>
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
              {mode === "register" && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-name" className="text-xs font-medium text-slate-200 block">
                    Display Name <span className="text-red-400">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="aece-input pl-10 bg-[#070B16]/90 border-white/12 text-white"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="text-xs font-medium text-slate-200 block">
                  Email Address <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="researcher@organization.org"
                    className="aece-input pl-10 bg-[#070B16]/90 border-white/12 text-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="auth-pw" className="text-xs font-medium text-slate-200 block">
                  Passphrase <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-pw"
                    type={showPw ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your passphrase"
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
              </div>

              {mode === "register" && (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="auth-confirm-pw" className="text-xs font-medium text-slate-200 block">
                      Confirm Passphrase <span className="text-red-400">*</span>
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-confirm-pw"
                        type={showPw ? "text" : "password"}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your passphrase"
                        className="aece-input pl-10 bg-[#070B16]/90 border-white/12 text-white"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="auth-ws" className="text-xs font-medium text-slate-200 block">
                      Workspace Name (Optional)
                    </label>
                    <div className="relative">
                      <Layers className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-ws"
                        type="text"
                        value={workspaceName}
                        onChange={(e) => setWorkspaceName(e.target.value)}
                        placeholder="AI Ethics Review Board"
                        className="aece-input pl-10 bg-[#070B16]/90 border-white/12 text-white"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            <Button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-cyan-400 via-blue-500 to-violet-500 hover:from-cyan-300 hover:via-blue-400 hover:to-violet-400 shadow-[0_12px_32px_-8px_rgba(56,189,248,0.55)] transition-all"
            >
              {submitting
                ? "Authenticating..."
                : mode === "login"
                  ? "Enter Workspace"
                  : "Create Account & Enter"}
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
