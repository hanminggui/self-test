import React from "react";
import { Users, Globe, Compass, ChevronRight, Sparkles } from "lucide-react";
import { Spinner } from "@astryxdesign/core/Spinner";
import { useLocale } from "../../contexts/LocaleContext";
import { getOctantSectorConfigs } from "../../constants/adminConstants";
import { CompositeArchetypeAvatar } from "../avatar/CompositeArchetypeAvatar";
import { normalizeQuadrantCode } from "../avatar/avatarTraits";
import {
  ARCHETYPE_PILL_STYLES,
  SubjectTypeBadge,
} from "../leaderboard/leaderboardConfig";
import type {
  CognitiveNeighborhoodResponse,
  MetricPercentileRank,
  PercentileMetricKey,
} from "../../../backend/models";

interface CognitiveNeighborhoodPanelProps {
  data: CognitiveNeighborhoodResponse | null;
  loading: boolean;
  error?: string | null;
  scope: "global" | "friends";
  canUseFriendsScope?: boolean;
  onScopeChange: (nextScope: "global" | "friends") => void;
  onOpenReport: (sessionId: string) => void;
}

interface PercentileMeta {
  key: PercentileMetricKey;
  titleEn: string;
  titleZh: string;
  formatValue: (v: number) => string;
}

const PERCENTILE_CARD_SPECS: PercentileMeta[] = [
  {
    key: "accuracy",
    titleEn: "First-Order Accuracy",
    titleZh: "一阶任务准确率",
    formatValue: (v) => `${(v * 100).toFixed(1)}%`,
  },
  {
    key: "d_prime",
    titleEn: "Perceptual Sensitivity (d')",
    titleZh: "感知敏感度 (d')",
    formatValue: (v) => v.toFixed(2),
  },
  {
    key: "m_ratio",
    titleEn: "Metacognitive Harmony",
    titleZh: "元认知协调度 (M_ratio)",
    formatValue: (v) => v.toFixed(2),
  },
  {
    key: "calibration_bias",
    titleEn: "Calibration Precision",
    titleZh: "置信校准精度",
    formatValue: (v) => (v > 0 ? `+${v.toFixed(2)}` : v.toFixed(2)),
  },
];

export const CognitiveNeighborhoodPanel: React.FC<CognitiveNeighborhoodPanelProps> = ({
  data,
  loading,
  error,
  scope,
  canUseFriendsScope = false,
  onScopeChange,
  onOpenReport,
}) => {
  const { locale } = useLocale();
  const isEn = String(locale).toLowerCase().startsWith("en");
  const octantConfigs = getOctantSectorConfigs(locale);

  const formatStandingText = (rank: MetricPercentileRank) => {
    if (rank.insufficient_sample) {
      return isEn ? "Insufficient peer sample" : "样本积累中";
    }
    if (isEn) {
      return `Top ${rank.top_percent.toFixed(1)}% · Beats ${rank.percentile.toFixed(1)}% of peers`;
    }
    return `Top ${rank.top_percent.toFixed(1)}% · 超越 ${rank.percentile.toFixed(1)}% 同伴`;
  };

  return (
    <section
      id="cognitive-neighborhood"
      aria-label={isEn ? "Cognitive Neighborhood & Percentile Ranks" : "4D 认知邻域与同行百分位"}
      className="rounded-[28px] bg-white dark:bg-[#0E0E16] border-2 border-stone-900 dark:border-white/20 shadow-[0_6px_0_#1c1917] dark:shadow-[4px_4px_0px_#CCFF00] p-4 sm:p-6 space-y-5"
    >
      {/* Header Row + Global/Friends Capsule */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-lg sm:text-xl font-black text-stone-950 dark:text-white tracking-tight flex items-center gap-2">
            <Compass className="w-5 h-5 text-amber-600 dark:text-[#CCFF00] shrink-0" />
            <span>
              {isEn ? "Cognitive Neighborhood & Percentile Ranks" : "4D 认知邻域与同行百分位"}
            </span>
          </h2>
          <p className="text-xs text-stone-600 dark:text-slate-400 font-medium">
            {data
              ? isEn
                ? `Compared against ${data.population_size} distinct peers · Showing ${data.neighbors.length} nearest 4D manifold neighbors`
                : `基于 ${data.population_size} 位独立受测者计算 · 展示 4D 流形最近的 ${data.neighbors.length} 位同伴`
              : isEn
              ? "Percentile standings and 15-peer 4D Euclidean neighborhood"
              : "核心心理测量指标百分位排名与 4D 欧氏空间 15 近邻微簇"}
          </p>
        </div>

        {canUseFriendsScope && (
          <div
            role="radiogroup"
            aria-label={isEn ? "Comparison Scope" : "对比人群范围"}
            className="inline-flex items-center p-1 rounded-2xl bg-[#FFFBEB] dark:bg-[#12121C] border-2 border-stone-900 dark:border-white/20 gap-1 self-start sm:self-auto"
          >
            <button
              type="button"
              role="radio"
              aria-checked={scope === "global"}
              onClick={() => onScopeChange("global")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                scope === "global"
                  ? "bg-[#FBBF24] dark:bg-[#CCFF00] text-stone-950 dark:text-[#08080C] border-2 border-stone-900 dark:border-black shadow-[0_2px_0_#1c1917] dark:shadow-none"
                  : "text-stone-700 dark:text-slate-300 hover:text-stone-950 dark:hover:text-white border-2 border-transparent"
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{isEn ? "Global" : "全域"}</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={scope === "friends"}
              onClick={() => onScopeChange("friends")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                scope === "friends"
                  ? "bg-[#FBBF24] dark:bg-[#CCFF00] text-stone-950 dark:text-[#08080C] border-2 border-stone-900 dark:border-black shadow-[0_2px_0_#1c1917] dark:shadow-none"
                  : "text-stone-700 dark:text-slate-300 hover:text-stone-950 dark:hover:text-white border-2 border-transparent"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{isEn ? "Friends" : "好友圈"}</span>
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border-2 border-amber-700/40 dark:border-amber-400/50 text-xs space-y-1">
          <div className="font-black text-amber-950 dark:text-amber-300">
            {isEn ? "Neighborhood unavailable" : "邻域数据暂不可用"}
          </div>
          <p className="text-amber-900 dark:text-amber-200 font-medium">{error}</p>
        </div>
      )}

      {loading && !data && (
        <div className="flex items-center justify-center gap-2.5 py-8 text-xs font-bold text-stone-600 dark:text-slate-300">
          <Spinner size="sm" />
          <span>
            {isEn ? "Computing percentiles and 4D KNN cluster..." : "正在计算百分位与 4D KNN 邻域..."}
          </span>
        </div>
      )}

      {data && (
        <div className="space-y-5">
          {/* 4 Percentile KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {PERCENTILE_CARD_SPECS.map((spec) => {
              const rank = data.percentiles[spec.key];
              const pct = rank.insufficient_sample
                ? 0
                : Math.max(0, Math.min(100, rank.percentile));
              const fillClass = rank.insufficient_sample
                ? "bg-stone-400 dark:bg-slate-600"
                : rank.percentile >= 80
                ? "bg-emerald-500 dark:bg-[#CCFF00]"
                : rank.percentile >= 50
                ? "bg-amber-500 dark:bg-[#38BDF8]"
                : "bg-orange-500 dark:bg-amber-400";

              return (
                <div
                  key={spec.key}
                  className="p-3.5 rounded-2xl bg-[#FFFDF8] dark:bg-[#12121C] border-2 border-stone-900/20 dark:border-white/15 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-stone-800 dark:text-slate-200 truncate">
                      {isEn ? spec.titleEn : spec.titleZh}
                    </span>
                    <span className="text-sm font-mono font-black text-stone-950 dark:text-[#CCFF00] tabular-nums shrink-0">
                      {spec.formatValue(rank.value)}
                    </span>
                  </div>

                  <div
                    role="progressbar"
                    aria-label={isEn ? spec.titleEn : spec.titleZh}
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="w-full h-2.5 rounded-full bg-stone-200 dark:bg-white/10 border border-stone-900/15 dark:border-white/10 overflow-hidden"
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${fillClass}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="text-[11px] font-bold text-stone-700 dark:text-slate-300 tabular-nums">
                    {formatStandingText(rank)}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 15 Closest 4D Peers */}
          {data.neighbors.length > 0 ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-stone-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-[#CCFF00]" />
                  <span>
                    {isEn
                      ? `Closest Cognitive Peers (${data.neighbors.length}/${data.k})`
                      : `4D 流形最近认知同伴 (${data.neighbors.length}/${data.k})`}
                  </span>
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {data.neighbors.map((peer) => {
                  const quad = normalizeQuadrantCode(peer.quadrant_code);
                  const archStyle = ARCHETYPE_PILL_STYLES[quad];
                  const octConf = octantConfigs[quad] || octantConfigs["Q1-CAL"];
                  const sim = peer.similarity ?? 0;
                  const dist = (peer.peer_distance ?? 0).toFixed(3);
                  const peerName = peer.nickname || peer.name;

                  return (
                    <button
                      key={peer.id}
                      type="button"
                      onClick={() => onOpenReport(peer.id)}
                      className="group w-full text-left p-3 rounded-2xl bg-[#FFFDF8] dark:bg-[#12121C] hover:bg-[#FFFBEB] dark:hover:bg-[#181826] border-2 border-stone-900/20 dark:border-white/15 hover:border-stone-900 dark:hover:border-[#CCFF00] transition-all cursor-pointer flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl overflow-hidden border-2 border-stone-900 dark:border-white/25 bg-white dark:bg-[#08080C] shrink-0 flex items-center justify-center">
                          {peer.avatar_url ? (
                            <img
                              src={peer.avatar_url}
                              alt={peerName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <CompositeArchetypeAvatar
                              quadrantCode={quad}
                              metrics={peer.metrics || peer}
                              variant="avatar"
                              theme="auto"
                              showAnimation={false}
                              title={peerName}
                              className="w-full h-full"
                            />
                          )}
                        </div>

                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-black text-stone-950 dark:text-white truncate group-hover:underline">
                              {peerName}
                            </span>
                            <SubjectTypeBadge
                              entry={{ subject_type: peer.subject_type || "HUMAN" }}
                              isEn={isEn}
                              compact
                            />
                          </div>

                          <div className="flex items-center gap-1.5 text-[11px] font-mono text-stone-600 dark:text-slate-400">
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-sans text-[10px] font-bold border ${archStyle.pill}`}
                            >
                              {octConf?.name || quad}
                            </span>
                            <span className="tabular-nums">
                              D* {(peer.metrics?.d_star ?? peer.d_star ?? 0.5).toFixed(2)}
                            </span>
                            <span className="tabular-nums">
                              M {(peer.metrics?.m_ratio ?? peer.m_ratio ?? 0.9).toFixed(2)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 flex items-center gap-1.5">
                        <div>
                          <div className="text-xs font-mono font-black text-emerald-800 dark:text-[#CCFF00] tabular-nums">
                            {sim}%
                          </div>
                          <div className="text-[10px] font-mono font-bold text-stone-500 dark:text-slate-400 tabular-nums">
                            Δ{dist}
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-stone-400 group-hover:text-stone-950 dark:group-hover:text-[#CCFF00]" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-[#FFFBEB] dark:bg-[#12121C] border-2 border-stone-900/20 dark:border-white/15 text-xs space-y-1">
              <div className="font-black text-stone-950 dark:text-white">
                {isEn ? "No peers in this scope yet" : "当前对比范围内暂无其他同伴"}
              </div>
              <p className="text-stone-600 dark:text-slate-400 font-medium">
                {isEn
                  ? "Switch back to Global scope or invite friends to build your local neighborhood."
                  : "可切回全域视野或邀请好友完成评测以构建本地认知微簇。"}
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
