import { BrainCircuit, Gavel, Scale, ShieldCheck, ArrowRight } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { AuthUser, WorkspaceSummary } from "@/lib/api/types";

export function WorkspaceOnboardingModal({
  open,
  onClose,
  user,
  workspace,
}: {
  open: boolean;
  onClose: () => void;
  user: AuthUser | null;
  workspace?: WorkspaceSummary;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="bg-card border-border text-foreground max-w-xl">
        <DialogHeader>
          <div className="flex items-center gap-2.5 text-primary mb-1">
            <ShieldCheck className="w-5 h-5" />
            <span className="text-xs font-mono uppercase tracking-wider">AECE 2.0 Workspace</span>
          </div>
          <DialogTitle className="text-xl font-display">
            Welcome, {user?.displayName ?? "Researcher"}
          </DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Active workspace:{" "}
            <strong className="text-foreground">{workspace?.name ?? "Default Workspace"}</strong>{" "}
            {workspace?.role ? `(${workspace.role})` : ""}. AECE provides computational ethical
            decision-support while keeping human oversight authoritative.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-2 text-xs">
          <div className="p-3.5 rounded-lg bg-muted/40 border border-border space-y-1.5">
            <BrainCircuit className="w-4 h-4 text-primary" />
            <div className="font-semibold text-foreground">Cognition Lab</div>
            <p className="text-muted-foreground">
              Evaluate human and AI decisions across 5 ethical frameworks.
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-muted/40 border border-border space-y-1.5">
            <Scale className="w-4 h-4 text-primary" />
            <div className="font-semibold text-foreground">Fairness & Risk</div>
            <p className="text-muted-foreground">
              Profile datasets and map operational hazards transparently.
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-muted/40 border border-border space-y-1.5">
            <Gavel className="w-4 h-4 text-primary" />
            <div className="font-semibold text-foreground">Governance</div>
            <p className="text-muted-foreground">
              Review flagged cases, apply overrides, and inspect audit trails.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" onClick={onClose}>
            Enter Workspace
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
