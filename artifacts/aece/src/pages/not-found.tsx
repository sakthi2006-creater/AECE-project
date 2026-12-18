import { Link } from "wouter";
import { AlertCircle } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-[60vh] w-full flex items-center justify-center p-6">
      <div className="w-full max-w-md glass-panel rounded-2xl border border-white/10 p-6 space-y-4">
        <div className="flex items-center gap-3">
          <AlertCircle className="h-7 w-7 text-destructive shrink-0" />
          <h1 className="text-2xl font-display font-bold text-white">404 Page Not Found</h1>
        </div>
        <p className="text-sm text-muted-foreground font-mono">
          The requested route is not registered in this AECE workspace.
        </p>
        <div>
          <Link href="/" className="text-sm font-mono text-primary hover:underline">
            Return to Overview
          </Link>
        </div>
      </div>
    </div>
  );
}
