import { useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  FileText,
  Heart,
  Layers,
  Scale,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

interface FrameworkNode {
  id: string;
  label: string;
  focus: string;
  detail: string;
  x: number;
  y: number;
  color: string;
  glow: string;
  icon: typeof Scale;
  dur: string;
}

const FRAMEWORK_NODES: FrameworkNode[] = [
  {
    id: "utilitarian",
    label: "Utilitarian",
    focus: "Net welfare & aggregate outcomes",
    detail: "Quantifies benefits vs. harms across all affected stakeholders.",
    x: 270,
    y: 44,
    color: "#3B82F6",
    glow: "rgba(59,130,246,0.55)",
    icon: Scale,
    dur: "3.4s",
  },
  {
    id: "deontological",
    label: "Deontological",
    focus: "Duties, rights & universal rules",
    detail: "Enforces non-negotiable rights, consent, and moral duties.",
    x: 438,
    y: 120,
    color: "#06B6D4",
    glow: "rgba(6,182,212,0.55)",
    icon: Shield,
    dur: "4.1s",
  },
  {
    id: "virtue",
    label: "Virtue Ethics",
    focus: "Integrity, transparency & wisdom",
    detail: "Evaluates institutional character, honesty, and accountability.",
    x: 416,
    y: 282,
    color: "#A855F7",
    glow: "rgba(168,85,247,0.55)",
    icon: Sparkles,
    dur: "3.8s",
  },
  {
    id: "care",
    label: "Care Ethics",
    focus: "Vulnerability & relational equity",
    detail: "Prioritizes protection of vulnerable groups and human dignity.",
    x: 124,
    y: 282,
    color: "#10B981",
    glow: "rgba(16,185,129,0.55)",
    icon: Heart,
    dur: "4.3s",
  },
  {
    id: "context",
    label: "Contextual",
    focus: "Domain norms & operational fit",
    detail: "Adapts evaluation to healthcare, finance, civic, or safety norms.",
    x: 102,
    y: 120,
    color: "#F59E0B",
    glow: "rgba(245,158,11,0.55)",
    icon: Layers,
    dur: "3.6s",
  },
];

const CX = 270;
const CY = 192;

export function EthicalIntelligenceNetwork({ compact = false }: { compact?: boolean }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const activeId = hoveredId ?? selectedId;
  const activeNode = FRAMEWORK_NODES.find((n) => n.id === activeId) ?? null;

  return (
    <div className="relative w-full select-none">
      <div className="relative mx-auto max-w-[540px]">
        <svg
          viewBox="0 0 540 390"
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label="AECE Ethical Intelligence Network connecting five ethical frameworks, evidence, fairness, risk, explainability, and accountability to the central Decision Core"
        >
          <defs>
            <radialGradient id="aece-sphere-grad" cx="42%" cy="38%" r="60%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.95" />
              <stop offset="45%" stopColor="#3B82F6" stopOpacity="0.82" />
              <stop offset="85%" stopColor="#7C3AED" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#1E1B4B" stopOpacity="0.95" />
            </radialGradient>
            <radialGradient id="aece-ambient-aura" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.34" />
              <stop offset="50%" stopColor="#8B5CF6" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#060913" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="aece-orbital-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.7" />
              <stop offset="50%" stopColor="#3B82F6" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#A855F7" stopOpacity="0.7" />
            </linearGradient>
          </defs>

          {/* Ambient Core Aura */}
          <circle cx={CX} cy={CY} r="165" fill="url(#aece-ambient-aura)" />

          {/* Slowly Rotating Orbital Rings */}
          <g className="aece-orbit-slow" style={{ transformOrigin: `${CX}px ${CY}px` }}>
            <circle
              cx={CX}
              cy={CY}
              r="146"
              fill="none"
              stroke="url(#aece-orbital-grad)"
              strokeWidth="1"
              strokeDasharray="4 8"
              opacity="0.55"
            />
            <circle cx={CX + 146} cy={CY} r="2.5" fill="#22D3EE" opacity="0.85" />
            <circle cx={CX - 146} cy={CY} r="2.5" fill="#A855F7" opacity="0.85" />
          </g>

          <g className="aece-orbit-reverse" style={{ transformOrigin: `${CX}px ${CY}px` }}>
            <circle
              cx={CX}
              cy={CY}
              r="104"
              fill="none"
              stroke="url(#aece-orbital-grad)"
              strokeWidth="1.2"
              strokeDasharray="10 6"
              opacity="0.45"
            />
          </g>

          {/* Lateral & Bottom Intelligence Layer Paths (Evidence -> Core -> Explainability / Accountability) */}
          <line x1="72" y1={CY} x2={CX - 54} y2={CY} stroke="#38BDF8" strokeOpacity="0.4" strokeWidth="1.2" />
          <line x1={CX + 54} y1={CY} x2="468" y2={CY} stroke="#22D3EE" strokeOpacity="0.4" strokeWidth="1.2" />
          <line x1={CX} y1={CY + 54} x2={CX} y2="334" stroke="#10B981" strokeOpacity="0.45" strokeWidth="1.2" />

          {/* Framework Connecting Paths + Moving Light Particles */}
          {FRAMEWORK_NODES.map((node) => {
            const isHighlighted = activeId === node.id;
            const dimmed = Boolean(activeId && !isHighlighted);
            const pathId = `aece-path-${node.id}`;
            const pathD = `M ${node.x} ${node.y} L ${CX} ${CY}`;
            return (
              <g key={node.id}>
                <path
                  id={pathId}
                  d={pathD}
                  fill="none"
                  stroke={node.color}
                  strokeWidth={isHighlighted ? 2.4 : 1.3}
                  strokeOpacity={dimmed ? 0.16 : isHighlighted ? 0.95 : 0.5}
                  className="transition-all duration-300"
                />
                <path
                  d={pathD}
                  fill="none"
                  stroke={node.color}
                  strokeWidth={isHighlighted ? 2.8 : 1.6}
                  strokeDasharray="4 14"
                  strokeOpacity={dimmed ? 0.12 : 0.85}
                  className="aece-signal-flow"
                />
                {/* Moving Light Particle */}
                <circle r={isHighlighted ? 3.5 : 2.3} fill={node.color} opacity={dimmed ? 0.2 : 0.95}>
                  <animateMotion dur={node.dur} repeatCount="indefinite" rotate="auto">
                    <mpath href={`#${pathId}`} />
                  </animateMotion>
                </circle>
              </g>
            );
          })}

          {/* Central AECE Decision Core */}
          <g transform={`translate(${CX}, ${CY})`}>
            <circle
              r="58"
              fill="url(#aece-ambient-aura)"
              className="aece-core-breathe"
            />
            <circle
              r="46"
              fill="url(#aece-sphere-grad)"
              stroke="#67E8F9"
              strokeOpacity="0.7"
              strokeWidth="1.5"
            />
            <circle
              r="52"
              fill="none"
              stroke="#38BDF8"
              strokeOpacity="0.3"
              strokeWidth="1"
            />
            <text
              y="-5"
              textAnchor="middle"
              className="fill-white font-display text-[20px] font-bold tracking-tight"
            >
              Æ
            </text>
            <text
              y="13"
              textAnchor="middle"
              className="fill-cyan-100 font-mono text-[8.5px] font-semibold uppercase tracking-[0.16em]"
            >
              DECISION CORE
            </text>
          </g>

          {/* FAIRNESS & RISK Telemetry Pills Flanking Core */}
          <g transform={`translate(${CX - 94}, ${CY})`}>
            <rect
              x="-34"
              y="-11"
              width="68"
              height="22"
              rx="11"
              fill="#09131F"
              stroke="#10B981"
              strokeOpacity="0.55"
            />
            <BarChart3 x="-25" y="-5" width="10" height="10" className="text-emerald-400" />
            <text
              x="6"
              y="3.5"
              textAnchor="middle"
              className="fill-emerald-300 font-mono text-[8.5px] font-semibold"
            >
              FAIRNESS
            </text>
          </g>

          <g transform={`translate(${CX + 94}, ${CY})`}>
            <rect
              x="-29"
              y="-11"
              width="58"
              height="22"
              rx="11"
              fill="#191018"
              stroke="#F59E0B"
              strokeOpacity="0.6"
            />
            <AlertTriangle x="-21" y="-5" width="10" height="10" className="text-amber-400" />
            <text
              x="7"
              y="3.5"
              textAnchor="middle"
              className="fill-amber-300 font-mono text-[8.5px] font-semibold"
            >
              RISK
            </text>
          </g>

          {/* Evidence Node (Left) */}
          <g transform={`translate(56, ${CY})`}>
            <rect
              x="-52"
              y="-18"
              width="104"
              height="36"
              rx="9"
              fill="#0B1324"
              stroke="#38BDF8"
              strokeOpacity="0.45"
            />
            <FileText x="-42" y="-7" width="14" height="14" className="text-sky-400" />
            <text x="-22" y="-1" className="fill-foreground font-sans text-[10px] font-semibold">
              Evidence
            </text>
            <text x="-22" y="10" className="fill-muted-foreground font-mono text-[7px]">
              Data · Context · Impact
            </text>
          </g>

          {/* Explainability Node (Right) */}
          <g transform={`translate(484, ${CY})`}>
            <rect
              x="-56"
              y="-18"
              width="112"
              height="36"
              rx="9"
              fill="#0B1324"
              stroke="#06B6D4"
              strokeOpacity="0.5"
            />
            <Search x="-47" y="-7" width="14" height="14" className="text-cyan-400" />
            <text x="-28" y="-1" className="fill-foreground font-sans text-[10px] font-semibold">
              Explainability
            </text>
            <text x="-28" y="10" className="fill-muted-foreground font-mono text-[6.8px]">
              Reasoning · Conflicts · Limits
            </text>
          </g>

          {/* Accountability Node (Bottom) */}
          <g transform={`translate(${CX}, 352)`}>
            <rect
              x="-68"
              y="-18"
              width="136"
              height="36"
              rx="9"
              fill="#09171B"
              stroke="#10B981"
              strokeOpacity="0.55"
            />
            <ShieldCheck x="-57" y="-7" width="14" height="14" className="text-emerald-400" />
            <text x="-37" y="-1" className="fill-foreground font-sans text-[10px] font-semibold">
              Accountability
            </text>
            <text x="-37" y="10" className="fill-muted-foreground font-mono text-[6.8px]">
              Audit · Governance · Traceability
            </text>
          </g>

          {/* Five Interactive Ethical Framework Nodes */}
          {FRAMEWORK_NODES.map((node) => {
            const Icon = node.icon;
            const isHighlighted = activeId === node.id;
            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                onMouseEnter={() => setHoveredId(node.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => setSelectedId((prev) => (prev === node.id ? null : node.id))}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`${node.label}: ${node.focus}`}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedId((prev) => (prev === node.id ? null : node.id));
                  }
                }}
              >
                <circle
                  r={isHighlighted ? 26 : 22}
                  fill={node.glow}
                  opacity={isHighlighted ? 0.38 : 0.16}
                  className="transition-all duration-300"
                />
                <circle
                  r={isHighlighted ? 20 : 17}
                  fill="#0B1120"
                  stroke={node.color}
                  strokeWidth={isHighlighted ? 2.2 : 1.5}
                  className="transition-all duration-200"
                />
                <Icon
                  x={-8}
                  y={-8}
                  width={16}
                  height={16}
                  style={{ color: node.color }}
                />
                <text
                  y={node.y < 80 ? -25 : 30}
                  textAnchor="middle"
                  className="fill-foreground font-sans text-[11px] font-semibold"
                >
                  {node.label}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Interactive Node Context Bar */}
        {!compact && (
          <div className="mt-1 flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-[#0B1120]/80 border border-white/10 backdrop-blur-md text-[11px]">
            <div className="min-w-0">
              {activeNode ? (
                <p className="truncate">
                  <span className="font-semibold" style={{ color: activeNode.color }}>
                    {activeNode.label}
                  </span>
                  <span className="text-muted-foreground"> — {activeNode.detail}</span>
                </p>
              ) : (
                <p className="text-muted-foreground truncate">
                  Hover or click any of the 5 framework nodes to trace its normative signal path
                </p>
              )}
            </div>
            <span className="font-mono text-[10px] text-cyan-400 shrink-0">
              {selectedId ? "LOCKED" : "LIVE GRAPH"}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
