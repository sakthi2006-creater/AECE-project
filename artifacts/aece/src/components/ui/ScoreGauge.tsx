import { getDecisionColors } from "@/lib/utils";

interface ScoreGaugeProps {
  score: number;
  decision?: string;
  size?: number;
  strokeWidth?: number;
  label?: string;
}

export function ScoreGauge({
  score,
  decision,
  size = 180,
  strokeWidth = 10,
  label = "Composite Index",
}: ScoreGaugeProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const safeScore = Math.max(0, Math.min(100, Number.isFinite(score) ? score : 0));
  const offset = circumference - (safeScore / 100) * circumference;
  const colors = getDecisionColors(decision || "CONDITIONAL");

  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label}: ${safeScore.toFixed(1)} out of 100${decision ? `, ${decision}` : ""}`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          strokeWidth={strokeWidth}
          fill="transparent"
          className="text-muted/60"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={colors.hex}
          strokeWidth={strokeWidth}
          fill="transparent"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        <span className="text-3xl sm:text-4xl font-mono font-semibold tabular-nums text-foreground">
          {safeScore.toFixed(0)}
        </span>
        <span className="text-[11px] text-muted-foreground mt-0.5">{label}</span>
        {decision && (
          <span className={`text-[11px] font-semibold uppercase tracking-wider mt-1.5 ${colors.text}`}>
            {decision}
          </span>
        )}
      </div>
    </div>
  );
}
