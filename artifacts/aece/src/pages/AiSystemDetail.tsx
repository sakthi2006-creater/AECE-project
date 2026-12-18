import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowLeft, Cpu } from "lucide-react";
import { Link, useRoute } from "wouter";
import { ErrorView, LoadingView, PageShell, VerdictPill, type VerdictKind } from "@/components/aece";
import { Button } from "@/components/ui/button";
import { v1Api } from "@/lib/api/client";
import { v1QueryKeys } from "@/lib/api/hooks";
import { isSafeHttpUrl } from "@/lib/safeUrl";

export function AiSystemDetail() {
  const [, params] = useRoute("/systems/:id");
  const id = Number(params?.id);
  const validId = Number.isInteger(id) && id > 0;

  const systemQuery = useQuery({
    queryKey: [...v1QueryKeys.all, "ai-systems", id] as const,
    queryFn: () => v1Api.getAiSystem(id),
    enabled: validId,
  });

  if (!validId) {
    return (
      <ErrorView
        title="Invalid AI System Identifier"
        error={`"${params?.id ?? ""}" is not a valid numeric AI System ID.`}
      />
    );
  }

  if (systemQuery.isLoading) {
    return <LoadingView label="Loading AI system profile..." />;
  }

  if (systemQuery.error || !systemQuery.data) {
    return (
      <ErrorView
        title="AI System not found"
        error={systemQuery.error ?? "System record unavailable."}
        onRetry={() => void systemQuery.refetch()}
      />
    );
  }

  const sys = systemQuery.data;
  const riskStatus: VerdictKind =
    sys.riskTier === "LOW"
      ? "APPROVED"
      : sys.riskTier === "MODERATE"
        ? "CONDITIONAL"
        : sys.riskTier === "HIGH"
          ? "FLAGGED"
          : "BLOCKED";

  return (
    <PageShell
      eyebrow={`AI System Profile · SYS-${sys.id}`}
      title={sys.name}
      accent="cyan"
      description={sys.purpose}
      badge={<VerdictPill status={riskStatus} label={`${sys.riskTier} RISK`} />}
      actions={
        <div className="flex gap-2">
          <Link href="/systems">
            <Button type="button" variant="outline" size="sm">
              <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
              Back to Registry
            </Button>
          </Link>
          <Link href={`/cognition?systemId=${sys.id}`}>
            <Button type="button" size="sm">
              Run Ethical Evaluation
            </Button>
          </Link>
        </div>
      }
    >
      <div className="aece-panel p-6 grid grid-cols-1 md:grid-cols-4 gap-6 text-xs">
        <div>
          <p className="aece-label">Accountable Owner</p>
          <p className="text-sm font-medium text-foreground mt-1">{sys.ownerName}</p>
        </div>
        <div>
          <p className="aece-label">Domain</p>
          <p className="text-sm font-medium text-foreground mt-1">{sys.domain}</p>
        </div>
        <div>
          <p className="aece-label">Deployment &amp; Lifecycle</p>
          <p className="text-sm font-mono text-foreground mt-1">
            {sys.deploymentStatus} · {sys.lifecycleStatus}
          </p>
        </div>
        <div>
          <p className="aece-label">Created</p>
          <p className="text-sm font-mono text-foreground mt-1">
            {format(new Date(sys.createdAt), "yyyy-MM-dd HH:mm")}
          </p>
        </div>
      </div>

      <div className="aece-panel-muted p-5 flex items-center gap-3 text-xs text-muted-foreground">
        <Cpu className="w-4 h-4 text-primary shrink-0" />
        <span>
          Documentation URL:{" "}
          {isSafeHttpUrl(sys.documentationUrl) ? (
            <a
              href={sys.documentationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline"
            >
              {sys.documentationUrl}
            </a>
          ) : sys.documentationUrl ? (
            <span className="font-mono text-amber-300">
              {sys.documentationUrl} (non-HTTP link blocked)
            </span>
          ) : (
            "No external model card linked."
          )}
        </span>
      </div>
    </PageShell>
  );
}
