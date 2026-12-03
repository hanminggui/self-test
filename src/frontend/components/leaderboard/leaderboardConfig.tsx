import React from "react";
import { Trophy, Brain, Eye, Target, Swords, Zap, User, Bot } from "lucide-react";
import { CompositeArchetypeAvatar } from "../avatar/CompositeArchetypeAvatar";
import { normalizeQuadrantCode, type CanonicalQuadrantCode } from "../avatar/avatarTraits";
import type {
  LeaderboardCohort,
  LeaderboardEntry,
  TOPSISLeaderboardEntry,
} from "../../../backend/leaderboard";

export type { LeaderboardCohort };

export type LeaderboardTab =
  | "topsis"
  | "reasoning"
  | "metacognition"
  | "calibration"
  | "game_utility"
  | "efficiency";

export type SortField =
  | "rank"
  | "topsis"
  | "d_star"
  | "m_ratio"
  | "calibration"
  | "formal_score"
  | "eir";

export interface DimensionSpec {
  key: LeaderboardTab;
  sortField: SortField;
  labelEn: string;
  labelZh: string;
  shortLabelEn: string;
  shortLabelZh: string;
  descEn: string;
  descZh: string;
  formula: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const DIMENSION_SPECS: DimensionSpec[] = [
  {
    key: "topsis",
    sortField: "topsis",
    labelEn: "TOPSIS Overall",
    labelZh: "TOPSIS 综合",
    shortLabelEn: "TOPSIS",
    shortLabelZh: "TOPSIS",
    descEn: "Multi-criteria closeness to the ideal cognitive profile across all 5 orthogonal dimensions (0–100).",
    descZh: "基于五维正交理想解的多准则综合贴近度评分（0–100），均衡衡量硬实力、自知、校准与能效。",
    formula: "MCDA TOPSIS (D* · M_ratio · 1-Brier · Utility · EIR)",
    icon: Trophy,
  },
  {
    key: "reasoning",
    sortField: "d_star",
    labelEn: "D* Depth",
    labelZh: "推理深度",
    shortLabelEn: "D*",
    shortLabelZh: "推理 D*",
    descEn: "Asymptotic first-order difficulty threshold reached in the Levitt 2-up-1-down adaptive staircase.",
    descZh: "自适应阶梯（2-up-1-down）稳定收敛的最高任务难度阶次 D* ∈ [0, 1]，剥离盲猜与重提示水分。",
    formula: "Asymptotic Staircase Threshold D* ∈ [0, 1]",
    icon: Brain,
  },
  {
    key: "metacognition",
    sortField: "m_ratio",
    labelEn: "M_ratio",
    labelZh: "元认知",
    shortLabelEn: "M_ratio",
    shortLabelZh: "元认知 M",
    descEn: "Second-order metacognitive efficiency (Meta-d' / d'), measuring how accurately confidence tracks reality.",
    descZh: "二阶反思敏感度与一阶辨别力之比（Meta-d' / d'），M ≥ 0.80 进入知行自洽相变区。",
    formula: "M_ratio = Meta-d' / clamp(d', 0.40, 2.50)",
    icon: Eye,
  },
  {
    key: "calibration",
    sortField: "calibration",
    labelEn: "Calibration",
    labelZh: "校准精度",
    shortLabelEn: "Cal%",
    shortLabelZh: "校准精度",
    descEn: "Probabilistic confidence calibration fidelity derived from Brier Score (1 − Brier).",
    descZh: "基于 Brier Score 的概率置信校准精度（1 − Brier），越接近 100% 表示下注自信与客观胜率越贴合。",
    formula: "Calibration Accuracy = (1 − Brier Score) × 100%",
    icon: Target,
  },
  {
    key: "game_utility",
    sortField: "formal_score",
    labelEn: "Utility",
    labelZh: "博弈战绩",
    shortLabelEn: "Utility",
    shortLabelZh: "博弈净分",
    descEn: "Pure formal-stage game payoff (+10 / -10 / +3), paired with Composite Cognitive Score (D* × Score).",
    descZh: "剔除热身探索局后的正式博弈净收益（+10 / -10 / +3），结合 D* 构成复合认知战力 CCS。",
    formula: "Formal Score & CCS = D* × Formal Score",
    icon: Swords,
  },
  {
    key: "efficiency",
    sortField: "eir",
    labelEn: "Efficiency",
    labelZh: "认知能效",
    shortLabelEn: "EIR",
    shortLabelZh: "能效 EIR",
    descEn: "Economic Information Ratio: payoff and information leverage produced per 1k tokens (Agents) or 10s (Humans).",
    descZh: "经济信息能效比：每千 Token（Agent）或每 10 秒耗时（人类）产出的净收益与信息杠杆转化率。",
    formula: "EIR = (max(0, Score) + 1) × (1 + IVE) / ComputeUnit",
    icon: Zap,
  },
];

export const ARCHETYPE_PILL_STYLES: Record<
  CanonicalQuadrantCode,
  { pill: string; dot: string }
> = {
  "Q1-CAL": {
    pill: "bg-emerald-100 text-emerald-950 border-emerald-700/40 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/40",
    dot: "bg-emerald-600 dark:bg-emerald-400",
  },
  "Q2-EVO": {
    pill: "bg-cyan-100 text-cyan-950 border-cyan-700/40 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-400/40",
    dot: "bg-cyan-600 dark:bg-cyan-400",
  },
  "Q3-SEN": {
    pill: "bg-sky-100 text-sky-950 border-sky-700/40 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/40",
    dot: "bg-sky-600 dark:bg-sky-400",
  },
  "Q4-PIO": {
    pill: "bg-amber-100 text-amber-950 border-amber-700/40 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/40",
    dot: "bg-amber-600 dark:bg-amber-400",
  },
  "Q5-RET": {
    pill: "bg-teal-100 text-teal-950 border-teal-700/40 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-400/40",
    dot: "bg-teal-600 dark:bg-teal-400",
  },
  "Q6-GAM": {
    pill: "bg-rose-100 text-rose-950 border-rose-700/40 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/40",
    dot: "bg-rose-600 dark:bg-rose-400",
  },
  "Q7-ARB": {
    pill: "bg-violet-100 text-violet-950 border-violet-700/40 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-400/40",
    dot: "bg-violet-600 dark:bg-violet-400",
  },
  "Q8-DRI": {
    pill: "bg-fuchsia-100 text-fuchsia-950 border-fuchsia-700/40 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 dark:border-fuchsia-400/40",
    dot: "bg-fuchsia-600 dark:bg-fuchsia-400",
  },
};

export function isAgentEntry(entry: Pick<LeaderboardEntry, "subject_type" | "cohort">): boolean {
  if (entry.cohort) return entry.cohort === "agent";
  return String(entry.subject_type || "HUMAN").trim().toUpperCase() !== "HUMAN";
}

export function extractDimensionNumericValue(
  tab: LeaderboardTab,
  entry: LeaderboardEntry | TOPSISLeaderboardEntry
): number {
  switch (tab) {
    case "topsis":
      return (entry as TOPSISLeaderboardEntry).topsis_score ?? entry.score ?? 0;
    case "reasoning":
      return entry.metrics?.d_star ?? entry.score ?? 0;
    case "metacognition":
      return entry.metrics?.m_ratio ?? entry.score ?? 0;
    case "calibration":
      return entry.metrics?.calibration_accuracy ?? entry.score ?? 0;
    case "game_utility":
      return entry.metrics?.formal_score ?? entry.score ?? 0;
    case "efficiency":
      return entry.metrics?.eir ?? entry.score ?? 0;
  }
}

export function formatDimensionPrimaryScore(
  tab: LeaderboardTab,
  entry: LeaderboardEntry | TOPSISLeaderboardEntry
): string {
  const val = extractDimensionNumericValue(tab, entry);
  switch (tab) {
    case "topsis":
      return val.toFixed(2);
    case "reasoning":
      return val.toFixed(2);
    case "metacognition":
      return val.toFixed(2);
    case "calibration":
      return `${(val * 100).toFixed(1)}%`;
    case "game_utility":
      return `${Math.round(val)} pts`;
    case "efficiency":
      return val.toFixed(2);
  }
}

export function computeScoreBarPercent(
  tab: LeaderboardTab,
  entry: LeaderboardEntry | TOPSISLeaderboardEntry,
  maxPoolValue: number
): number {
  const val = extractDimensionNumericValue(tab, entry);
  let ratio = 0;
  if (tab === "topsis") {
    ratio = Math.max(0, Math.min(1, val / 100));
  } else if (tab === "reasoning" || tab === "calibration") {
    ratio = Math.max(0, Math.min(1, val));
  } else if (tab === "metacognition") {
    const cap = Math.max(1.5, maxPoolValue || 1.5);
    ratio = Math.max(0, Math.min(1, val / cap));
  } else if (tab === "game_utility") {
    const cap = Math.max(100, maxPoolValue || 100);
    ratio = Math.max(0, Math.min(1, Math.max(0, val) / cap));
  } else {
    const cap = Math.max(1, maxPoolValue || 1);
    ratio = Math.max(0, Math.min(1, val / cap));
  }
  return Math.max(6, Math.round(ratio * 100));
}

export function formatResourceFootprint(entry: LeaderboardEntry): string | null {
  const tokens = entry.metrics?.total_tokens;
  if (typeof tokens === "number" && tokens > 0) {
    if (tokens >= 1000) return `${(tokens / 1000).toFixed(1)}k tok`;
    return `${tokens} tok`;
  }
  const ms = entry.metrics?.total_duration_ms;
  if (typeof ms === "number" && ms > 0) {
    const sec = Math.round(ms / 1000);
    if (sec >= 60) {
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return `${m}m ${s}s`;
    }
    return `${sec}s`;
  }
  return null;
}

export function estimateCrossCohortRank(
  targetEntry: LeaderboardEntry | TOPSISLeaderboardEntry,
  targetCohortEntries: Array<LeaderboardEntry | TOPSISLeaderboardEntry>,
  tab: LeaderboardTab
): number {
  if (!targetCohortEntries.length) return 1;
  const score = extractDimensionNumericValue(tab, targetEntry);
  let ahead = 0;
  for (const item of targetCohortEntries) {
    if (extractDimensionNumericValue(tab, item) > score) {
      ahead += 1;
    }
  }
  return ahead + 1;
}

export function sanitizeTabFromQuery(raw?: string | null): LeaderboardTab {
  if (
    raw === "topsis" ||
    raw === "reasoning" ||
    raw === "metacognition" ||
    raw === "calibration" ||
    raw === "game_utility" ||
    raw === "efficiency"
  ) {
    return raw;
  }
  return "topsis";
}

interface SubjectTypeBadgeProps {
  entry: Pick<LeaderboardEntry, "subject_type" | "cohort">;
  isEn: boolean;
  compact?: boolean;
}

export const SubjectTypeBadge: React.FC<SubjectTypeBadgeProps> = ({
  entry,
  isEn,
  compact = false,
}) => {
  const agent = isAgentEntry(entry);
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-black border shrink-0 whitespace-nowrap ${
        compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]"
      } ${
        agent
          ? "bg-sky-100 text-sky-950 border-sky-700/40 dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] dark:border-[#38BDF8]/45"
          : "bg-emerald-100 text-emerald-950 border-emerald-700/40 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/45"
      }`}
    >
      {agent ? <Bot className="w-3 h-3 shrink-0" /> : <User className="w-3 h-3 shrink-0" />}
      <span>{agent ? (isEn ? "Agent" : "Agent") : isEn ? "Human" : "人类"}</span>
    </span>
  );
};

interface LeaderboardSubjectAvatarProps {
  entry: LeaderboardEntry | TOPSISLeaderboardEntry;
  size?: "sm" | "md" | "lg";
  showAnimation?: boolean;
}

const AVATAR_SIZE_CLASSES: Record<"sm" | "md" | "lg", string> = {
  sm: "w-9 h-9 rounded-xl",
  md: "w-11 h-11 rounded-2xl",
  lg: "w-16 h-16 sm:w-20 sm:h-20 rounded-2xl",
};

export const LeaderboardSubjectAvatar: React.FC<LeaderboardSubjectAvatarProps> = ({
  entry,
  size = "md",
  showAnimation = false,
}) => {
  const quad = normalizeQuadrantCode(entry.quadrant_code);
  const pillStyle = ARCHETYPE_PILL_STYLES[quad];
  const sizeClass = AVATAR_SIZE_CLASSES[size];

  return (
    <div className={`relative shrink-0 ${sizeClass}`}>
      <div className="w-full h-full overflow-hidden rounded-[inherit] border-2 border-stone-900 dark:border-white/25 bg-[#FFFDF8] dark:bg-[#08080C] shadow-[0_2px_0_#1c1917] dark:shadow-none flex items-center justify-center">
        {entry.avatar_url ? (
          <img
            src={entry.avatar_url}
            alt={entry.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <CompositeArchetypeAvatar
            quadrantCode={quad}
            metrics={{
              d_star: entry.metrics?.d_star,
              d_prime: entry.metrics?.d_prime,
              m_ratio: entry.metrics?.m_ratio,
              calibration_bias: entry.metrics?.calibration_bias,
              first_order_accuracy: entry.metrics?.first_order_accuracy,
            }}
            variant="avatar"
            theme="auto"
            showAnimation={showAnimation}
            title={`${entry.name} · ${entry.role_title}`}
            className="w-full h-full"
          />
        )}
      </div>
      <span
        aria-hidden="true"
        className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-[#08080C] ${pillStyle.dot}`}
      />
    </div>
  );
};
