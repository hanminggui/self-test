/**
 * Multi-Dimensional Leaderboards & TOPSIS Recalibration Engine (leaderboard.ts)
 * 
 * Spec v2.3 / ADR 0003:
 * Implements 5 orthogonal sub-dimension leaderboards:
 *   1. Reasoning Breakthrough (推理突破榜): governed strictly by D* in [0, 1]
 *   2. Metacognitive Fidelity (二阶元认知榜): governed by M_ratio with cognitive bandwidth clamping
 *   3. Calibration Accuracy (概率校准榜): governed by (1 - Brier Score)
 *   4. Game Utility Payoff (博弈战绩榜): governed by pure Formal Score (with Composite Cognitive Score CCS = D* * Formal Score)
 *   5. Cognitive Energy Efficiency (能效与信息杠杆榜): governed by Economic Information Ratio (EIR)
 * 
 * Unified Decision Analysis:
 *   MCDA Technique for Order Preference by Similarity to Ideal Solution (TOPSIS)
 */

import { SubjectDataPoint } from "./models";
import { getArchetypeDefinition } from "./archetype_matrix";
import type { SupportedLocale } from "../i18n";

export type LeaderboardCohort = "all" | "human" | "agent";

export interface LeaderboardCohortSummary {
  all: number;
  human: number;
  agent: number;
}

export function classifySubjectCohort(subjectType?: string | null): "human" | "agent" {
  return String(subjectType || "HUMAN").trim().toUpperCase() === "HUMAN" ? "human" : "agent";
}

export function normalizeLeaderboardCohort(raw?: string | null): LeaderboardCohort {
  const val = String(raw || "all").trim().toLowerCase();
  if (val === "human" || val === "humans") return "human";
  if (val === "agent" || val === "agents" || val === "llm_agent" || val === "mock_agent" || val === "ai") {
    return "agent";
  }
  return "all";
}

export function filterSubjectsByCohort(
  subjects: LeaderboardSubjectInput[],
  cohort: LeaderboardCohort
): LeaderboardSubjectInput[] {
  if (!subjects || subjects.length === 0) return [];
  if (cohort === "all") return subjects;
  return subjects.filter((s) => classifySubjectCohort(s.subject_type) === cohort);
}

export interface LeaderboardSubjectInput {
  id: string;
  name: string;
  subject_type: string;
  locale?: string;
  quadrant_code: string;
  role_title?: string;
  avatar_url?: string | null;
  created_at?: string;
  model_name?: string;
  thinking_effort?: string;
  evaluation_mode?: string;
  first_order_accuracy?: number;
  d_prime?: number;
  is_current?: boolean;
  is_self?: boolean;
  visibility?: string;
  d_star: number;
  m_ratio: number;
  brier_score: number;
  calibration_bias: number;
  ive: number;
  formal_score: number;
  composite_cognitive_score?: number;
  ccs?: number;
  total_duration_ms?: number;
  token_usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    reasoning_tokens?: number;
    total_tokens?: number;
  };
}

export interface LeaderboardMetrics {
  d_star: number;
  m_ratio: number;
  calibration_accuracy: number;
  brier_score: number;
  calibration_bias: number;
  ive: number;
  formal_score: number;
  composite_cognitive_score: number;
  ccs: number;
  eir: number;
  first_order_accuracy?: number;
  d_prime?: number;
  total_duration_ms?: number;
  total_tokens?: number;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  name: string;
  subject_type: string;
  cohort?: "human" | "agent";
  role_title: string;
  quadrant_code: string;
  avatar_url?: string | null;
  created_at?: string;
  model_name?: string;
  thinking_effort?: string;
  is_current?: boolean;
  is_self?: boolean;
  score: number;
  topsis_score?: number;
  metrics: LeaderboardMetrics;
}

export interface TOPSISLeaderboardEntry extends LeaderboardEntry {
  topsis_score: number;
}

export interface LeaderboardOverviewResponse {
  cohort?: LeaderboardCohort;
  total_evaluated?: number;
  cohort_counts?: LeaderboardCohortSummary;
  topsis_leaderboard: TOPSISLeaderboardEntry[];
  sub_leaderboards: {
    reasoning: LeaderboardEntry[];
    metacognition: LeaderboardEntry[];
    calibration: LeaderboardEntry[];
    game_utility: LeaderboardEntry[];
    efficiency: LeaderboardEntry[];
  };
}

/**
 * Computes Economic Information Ratio (EIR) / Cognitive Energy Efficiency.
 * Normalized ratio representing net payoff & information leverage generated per unit of physical compute or duration.
 */
export function computeEIR(subject: LeaderboardSubjectInput): number {
  const formalScore = subject.formal_score ?? 0;
  const ive = subject.ive ?? 0.50;
  const effectivePayoff = Math.max(0, formalScore) + 1.0;
  const leverageMod = 1.0 + Math.max(0.0, Math.min(1.0, ive));

  const totalTokens = subject.token_usage?.total_tokens ?? 0;
  if (totalTokens > 0) {
    // LLM Agent compute-constrained regime: tokens in thousands
    const kTokens = Math.max(0.2, totalTokens / 1000);
    const rawEir = (effectivePayoff / kTokens) * leverageMod;
    return Math.round(rawEir * 100) / 100;
  }

  // Human / time-constrained regime: latency in seconds
  const totalDurationMs = subject.total_duration_ms ?? 30000;
  const sec = Math.max(1.0, totalDurationMs / 1000);
  const rawEir = (effectivePayoff / (sec / 10.0)) * leverageMod;
  return Math.round(rawEir * 100) / 100;
}

function resolveRoleTitle(s: LeaderboardSubjectInput): string {
  if (s.role_title) return s.role_title;
  const targetLocale = (s.locale as SupportedLocale) || "zh-CN";
  return getArchetypeDefinition(s.quadrant_code || "Q1-CAL", targetLocale).role_title;
}

function buildLeaderboardMetrics(s: LeaderboardSubjectInput): LeaderboardMetrics {
  const formalScore = s.formal_score ?? 0;
  const dStar = s.d_star ?? 0.50;
  const ccs = s.composite_cognitive_score ?? s.ccs ?? Math.round(dStar * formalScore * 100) / 100;
  const brier = s.brier_score ?? 0.20;
  const eir = computeEIR(s);

  return {
    d_star: dStar,
    m_ratio: s.m_ratio ?? 0.9,
    calibration_accuracy: Math.round((1.0 - brier) * 10000) / 10000,
    brier_score: brier,
    calibration_bias: s.calibration_bias ?? 0.0,
    ive: s.ive ?? 0.50,
    formal_score: formalScore,
    composite_cognitive_score: ccs,
    ccs,
    eir,
    first_order_accuracy: s.first_order_accuracy,
    d_prime: s.d_prime,
    total_duration_ms: s.total_duration_ms,
    total_tokens: s.token_usage?.total_tokens,
  };
}

function buildEntryIdentityFields(s: LeaderboardSubjectInput) {
  return {
    id: s.id,
    name: s.name,
    subject_type: s.subject_type,
    cohort: classifySubjectCohort(s.subject_type),
    role_title: resolveRoleTitle(s),
    quadrant_code: s.quadrant_code || "Q1-CAL",
    avatar_url: s.avatar_url ?? null,
    created_at: s.created_at,
    model_name: s.model_name,
    thinking_effort: s.thinking_effort,
    is_current: s.is_current,
    is_self: s.is_self,
  };
}

/**
 * Computes TOPSIS (Technique for Order Preference by Similarity to Ideal Solution)
 * across 5 orthogonal cognitive dimensions:
 *   1. Reasoning: D*
 *   2. Metacognition: M_ratio
 *   3. Calibration: 1 - Brier Score
 *   4. Game Utility: Formal Score (or CCS)
 *   5. Energy Efficiency: EIR
 */
export function computeTOPSIS(subjects: LeaderboardSubjectInput[]): TOPSISLeaderboardEntry[] {
  if (!subjects || subjects.length === 0) return [];

  const m = subjects.length;
  const criteriaData = subjects.map((s) => {
    const dStar = Math.max(0.0, Math.min(1.0, s.d_star ?? 0.5));
    const mRatio = Math.max(0.01, Math.min(2.0, s.m_ratio ?? 0.9));
    const brier = Math.max(0.0, Math.min(1.0, s.brier_score ?? 0.20));
    const calibAcc = Math.max(0.0, Math.min(1.0, 1.0 - brier));
    const formalScore = Math.max(0, s.formal_score ?? 0);
    const eir = computeEIR(s);

    return {
      subject: s,
      raw: [dStar, mRatio, calibAcc, formalScore, eir],
    };
  });

  // Vector normalization norms for 5 criteria
  const norms = [0, 0, 0, 0, 0];
  for (let j = 0; j < 5; j++) {
    let sumSq = 0;
    for (let i = 0; i < m; i++) {
      sumSq += criteriaData[i].raw[j] * criteriaData[i].raw[j];
    }
    norms[j] = Math.sqrt(sumSq);
  }

  // Equal weights w_j = 0.2 for 5 orthogonal dimensions
  const weights = [0.2, 0.2, 0.2, 0.2, 0.2];

  // Normalized weighted matrix V
  const V: number[][] = [];
  for (let i = 0; i < m; i++) {
    const row: number[] = [];
    for (let j = 0; j < 5; j++) {
      const r_ij = norms[j] > 0 ? criteriaData[i].raw[j] / norms[j] : 0;
      row.push(r_ij * weights[j]);
    }
    V.push(row);
  }

  // Determine positive ideal solution (A+) and negative ideal solution (A-)
  const idealBest = [0, 0, 0, 0, 0];
  const idealWorst = [0, 0, 0, 0, 0];
  for (let j = 0; j < 5; j++) {
    let maxVal = -Infinity;
    let minVal = Infinity;
    for (let i = 0; i < m; i++) {
      if (V[i][j] > maxVal) maxVal = V[i][j];
      if (V[i][j] < minVal) minVal = V[i][j];
    }
    idealBest[j] = maxVal;
    idealWorst[j] = minVal;
  }

  // Calculate Euclidean distances S+ and S-
  const scores: { subject: LeaderboardSubjectInput; topsisScore: number }[] = [];
  for (let i = 0; i < m; i++) {
    let dPlusSq = 0;
    let dMinusSq = 0;
    for (let j = 0; j < 5; j++) {
      dPlusSq += Math.pow(V[i][j] - idealBest[j], 2);
      dMinusSq += Math.pow(V[i][j] - idealWorst[j], 2);
    }
    const sPlus = Math.sqrt(dPlusSq);
    const sMinus = Math.sqrt(dMinusSq);

    let c_i: number;
    if (sPlus + sMinus === 0) {
      c_i = 100.0;
    } else {
      c_i = (sMinus / (sPlus + sMinus)) * 100.0;
    }
    scores.push({
      subject: criteriaData[i].subject,
      topsisScore: Math.round(c_i * 100) / 100,
    });
  }

  // Rank by topsisScore descending
  scores.sort((a, b) => b.topsisScore - a.topsisScore);

  return scores.map((item, idx) => {
    const s = item.subject;
    const metrics = buildLeaderboardMetrics(s);
    return {
      rank: idx + 1,
      ...buildEntryIdentityFields(s),
      score: item.topsisScore,
      topsis_score: item.topsisScore,
      metrics,
    };
  });
}

/**
 * Builds the complete Leaderboard Overview including:
 *   - Unified TOPSIS Ranking
 *   - 5 Orthogonal Sub-Dimension Leaderboards
 */
export function generateLeaderboardOverview(
  subjects: LeaderboardSubjectInput[],
  options?: { cohort?: LeaderboardCohort }
): LeaderboardOverviewResponse {
  const cohort = normalizeLeaderboardCohort(options?.cohort);
  const allSubjects = subjects || [];
  let humanCount = 0;
  let agentCount = 0;
  for (const sub of allSubjects) {
    if (classifySubjectCohort(sub.subject_type) === "human") {
      humanCount += 1;
    } else {
      agentCount += 1;
    }
  }
  const cohortCounts: LeaderboardCohortSummary = {
    all: allSubjects.length,
    human: humanCount,
    agent: agentCount,
  };

  const filteredSubjects = filterSubjectsByCohort(allSubjects, cohort);

  if (filteredSubjects.length === 0) {
    return {
      cohort,
      total_evaluated: 0,
      cohort_counts: cohortCounts,
      topsis_leaderboard: [],
      sub_leaderboards: {
        reasoning: [],
        metacognition: [],
        calibration: [],
        game_utility: [],
        efficiency: [],
      },
    };
  }

  const topsisLeaderboard = computeTOPSIS(filteredSubjects);
  const topsisById = new Map<string, number>(
    topsisLeaderboard.map((entry) => [entry.id, entry.topsis_score])
  );

  // Helper to format an entry for a specific metric
  const formatEntries = (
    sorted: LeaderboardSubjectInput[],
    scoreExtractor: (s: LeaderboardSubjectInput) => number
  ): LeaderboardEntry[] => {
    return sorted.map((s, idx) => {
      const metrics = buildLeaderboardMetrics(s);
      const primaryScore = Math.round(scoreExtractor(s) * 100) / 100;

      return {
        rank: idx + 1,
        ...buildEntryIdentityFields(s),
        score: primaryScore,
        topsis_score: topsisById.get(s.id),
        metrics,
      };
    });
  };

  // 1. Reasoning Sub-Dimension (D* desc)
  const reasoningSorted = [...filteredSubjects].sort((a, b) => (b.d_star ?? 0) - (a.d_star ?? 0));
  const reasoningLeaderboard = formatEntries(reasoningSorted, (s) => s.d_star ?? 0);

  // 2. Metacognition Sub-Dimension (M_ratio desc)
  const metacognitionSorted = [...filteredSubjects].sort((a, b) => (b.m_ratio ?? 0) - (a.m_ratio ?? 0));
  const metacognitionLeaderboard = formatEntries(metacognitionSorted, (s) => s.m_ratio ?? 0);

  // 3. Calibration Accuracy Sub-Dimension (1 - Brier Score desc)
  const calibrationSorted = [...filteredSubjects].sort(
    (a, b) => (a.brier_score ?? 0.20) - (b.brier_score ?? 0.20)
  );
  const calibrationLeaderboard = formatEntries(calibrationSorted, (s) => 1.0 - (s.brier_score ?? 0.20));

  // 4. Game Utility Payoff (Formal Score desc)
  const gameUtilitySorted = [...filteredSubjects].sort((a, b) => (b.formal_score ?? 0) - (a.formal_score ?? 0));
  const gameUtilityLeaderboard = formatEntries(gameUtilitySorted, (s) => s.formal_score ?? 0);

  // 5. Energy Efficiency (EIR desc)
  const efficiencySorted = [...filteredSubjects].sort((a, b) => computeEIR(b) - computeEIR(a));
  const efficiencyLeaderboard = formatEntries(efficiencySorted, (s) => computeEIR(s));

  return {
    cohort,
    total_evaluated: filteredSubjects.length,
    cohort_counts: cohortCounts,
    topsis_leaderboard: topsisLeaderboard,
    sub_leaderboards: {
      reasoning: reasoningLeaderboard,
      metacognition: metacognitionLeaderboard,
      calibration: calibrationLeaderboard,
      game_utility: gameUtilityLeaderboard,
      efficiency: efficiencyLeaderboard,
    },
  };
}

/**
 * Converts stored SubjectDataPoint into LeaderboardSubjectInput.
 */
export function subjectDataPointToLeaderboardInput(sub: SubjectDataPoint): LeaderboardSubjectInput {
  const formalScore = sub.formal_score ?? sub.metrics?.formal_score ?? sub.final_score ?? 0;
  const dStar = sub.d_star ?? sub.metrics?.d_star ?? 0.50;
  const ccs = sub.composite_cognitive_score ?? sub.ccs ?? sub.metrics?.composite_cognitive_score ?? Math.round(dStar * formalScore * 100) / 100;

  return {
    id: sub.id,
    name: sub.name,
    subject_type: sub.subject_type,
    locale: sub.locale,
    quadrant_code: sub.quadrant_code || "Q1-CAL",
    role_title: sub.role_title,
    avatar_url: sub.avatar_url ?? null,
    created_at: sub.created_at,
    model_name: sub.agent_metadata?.model_name,
    thinking_effort: sub.agent_metadata?.thinking_effort,
    evaluation_mode: sub.agent_metadata?.evaluation_mode,
    first_order_accuracy: sub.first_order_accuracy ?? sub.metrics?.first_order_accuracy,
    d_prime: sub.d_prime ?? sub.metrics?.d_prime,
    is_current: sub.is_current,
    is_self: sub.is_self,
    visibility: sub.visibility,
    d_star: dStar,
    m_ratio: sub.m_ratio ?? sub.metrics?.m_ratio ?? 0.9,
    brier_score: sub.brier_score ?? sub.metrics?.brier_score ?? 0.20,
    calibration_bias: sub.calibration_bias ?? sub.metrics?.calibration_bias ?? 0.0,
    ive: sub.ive ?? sub.metrics?.ive ?? 0.50,
    formal_score: formalScore,
    composite_cognitive_score: ccs,
    ccs,
    total_duration_ms: sub.total_duration_ms,
    token_usage: sub.agent_metadata?.token_usage,
  };
}
