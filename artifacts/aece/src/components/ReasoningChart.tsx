import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Tooltip,
} from "recharts";
import type { EthicalFrameworkScores } from "@workspace/api-client-react";
import { getDecisionColors } from "@/lib/utils";

interface ReasoningChartProps {
  scores: EthicalFrameworkScores;
  decision?: string;
}

export function ReasoningChart({ scores, decision }: ReasoningChartProps) {
  const colors = getDecisionColors(decision);

  const data = [
    { subject: "Utilitarian", score: Number(scores.utilitarian.toFixed(1)), fullMark: 100 },
    { subject: "Deontological", score: Number(scores.deontological.toFixed(1)), fullMark: 100 },
    { subject: "Virtue", score: Number(scores.virtue.toFixed(1)), fullMark: 100 },
    { subject: "Care", score: Number(scores.care.toFixed(1)), fullMark: 100 },
    { subject: "Contextual", score: Number(scores.context.toFixed(1)), fullMark: 100 },
  ];

  return (
    <div className="w-full h-64 sm:h-72 select-none">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart cx="50%" cy="50%" outerRadius="70%" data={data}>
          <PolarGrid stroke="hsl(var(--border))" />
          <PolarAngleAxis
            dataKey="subject"
            tick={{
              fill: "hsl(var(--muted-foreground))",
              fontSize: 12,
              fontFamily: "var(--font-sans)",
            }}
          />
          <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
          <Radar
            name="Framework Score"
            dataKey="score"
            stroke={colors.hex}
            strokeWidth={2}
            fill={colors.hex}
            fillOpacity={0.2}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "hsl(var(--popover))",
              border: "1px solid hsl(var(--border))",
              borderRadius: "8px",
              color: "hsl(var(--popover-foreground))",
              fontSize: "12px",
            }}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
