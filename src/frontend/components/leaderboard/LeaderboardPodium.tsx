import React from "react";
import { Crown, Medal, Award, Swords, ArrowUpRight } from "lucide-react";
import { useLocale } from "../../contexts/LocaleContext";
import { getOctantSectorConfigs } from "../../constants/adminConstants";
import type { LeaderboardEntry, TOPSISLeaderboardEntry } from "../../../backend/leaderboard";
import {
  ARCHETYPE_PILL_STYLES,
  DIMENSION_SPECS,
  LeaderboardSubjectAvatar,
  SubjectTypeBadge,
  computeScoreBarPercent,
  formatDimensionPrimaryScore,
  formatResourceFootprint,
  extractDimensionNumericValue,
  type LeaderboardTab,
} from "./leaderboardConfig";
import { normalizeQuadrantCode } from "../avatar/avatarTraits";

interface LeaderboardPodiumProps {
  entries: Array<LeaderboardEntry | TOPSISLeaderboardEntry>;
  activeTab: LeaderboardTab;
  targetSessionId: string | null;
  onOpenReport: (sessionId: string) => void;
  onStartDuel: (sessionIdA: string, sessionIdB: string) => void;
}

interface PodiumTheme {
  desktopOrder: string;
  heightOffset: string;
  surface: string;
  crestBg: string;
  crestIcon: React.ComponentType<{ className?: string }>;
  rankLabelEn: string;
  rankLabelZh: string;
  barFill: string;
}

const PODIUM_STYLES: Record<number, PodiumTheme> = {
  1: {
    desktopOrder: "md:order-2",
    heightOffset: "md:min-h-[346px] md:pt-6",
    surface:
      "bg-gradient-to-b from-[#FEF3C7] via-[#FFFBEB] to-white border-[2.5px] border-stone-900 shadow-[0_7px_0_#b45309] dark:from-[#1f1805] dark:via-[#12100b] dark:to-[#0E0E16] dark:border-[#FBBF24] dark:shadow-[5px_5px_0px_#FBBF24]",
    crestBg:
      "bg-[#FBBF24] text-stone-950 border-2 border-stone-900 dark:bg-[#FBBF24] dark:text-[#08080C] dark:border-black",
    crestIcon: Crown,
    rankLabelEn: "#1 CHAMPION",
    rankLabelZh: "#1 榜首领衔",
    barFill: "bg-amber-500 dark:bg-[#FBBF24]",
  },
  2: {
    desktopOrder: "md:order-1",
    heightOffset: "md:min-h-[314px]",
    surface:
      "bg-gradient-to-b from-slate-100 via-white to-white border-2 border-stone-900 shadow-[0_5px_0_#475569] dark:from-[#131722] dark:via-[#0E0E16] dark:to-[#0E0E16] dark:border-slate-300/60 dark:shadow-[4px_4px_0px_#94A3B8]",
    crestBg:
      "bg-slate-200 text-stone-950 border-2 border-stone-900 dark:bg-slate-200 dark:text-[#08080C] dark:border-black",
    crestIcon: Medal,
    rankLabelEn: "#2 RUNNER-UP",
    rankLabelZh: "#2 榜眼稳进",
    barFill: "bg-slate-600 dark:bg-slate-300",
  },
  3: {
    desktopOrder: "md:order-3",
    heightOffset: "md:min-h-[296px]",
    surface:
      "bg-gradient-to-b from-orange-100/80 via-[#FFFDF8] to-white border-2 border-stone-900 shadow-[0_5px_0_#9a3412] dark:from-[#1d1109] dark:via-[#0E0E16] dark:to-[#0E0E16] dark:border-orange-400/60 dark:shadow-[4px_4px_0px_#FB923C]",
    crestBg:
      "bg-orange-300 text-stone-950 border-2 border-stone-900 dark:bg-orange-400 dark:text-[#08080C] dark:border-black",
    crestIcon: Award,
    rankLabelEn: "#3 PODIUM",
    rankLabelZh: "#3 探花突围",
    barFill: "bg-orange-500 dark:bg-orange-400",
  },
};

export const LeaderboardPodium: React.FC<LeaderboardPodiumProps> = ({
  entries,
  activeTab,
  targetSessionId,
  onOpenReport,
  onStartDuel,
}) => {
  const { locale } = useLocale();
  const isEn = String(locale).toLowerCase().startsWith("en");
  const octantConfigs = getOctantSectorConfigs(locale);
  const top3 = entries.slice(0, 3);

  if (top3.length === 0) return null;

  const activeSpec =
    DIMENSION_SPECS.find((s) => s.key === activeTab) || DIMENSION_SPECS[0];
  const maxPoolVal = top3.reduce(
    (max, item) => Math.max(max, extractDimensionNumericValue(activeTab, item)),
    0
  );

  const gridClass =
    top3.length === 1
      ? "grid grid-cols-1 max-w-md mx-auto gap-4"
      : top3.length === 2
      ? "grid grid-cols-1 md:grid-cols-2 max-w-3xl mx-auto gap-4 items-end"
      : "grid grid-cols-1 md:grid-cols-3 gap-4 items-end";

  return (
    <section aria-label={isEn ? "Top 3 Podium" : "前序三甲领奖台"} className="space-y-3">
      <div className={gridClass}>
        {top3.map((entry, index) => {
          const rankNum = index + 1;
          const theme = PODIUM_STYLES[rankNum] || PODIUM_STYLES[3];
          const CrestIcon = theme.crestIcon;
          const quad = normalizeQuadrantCode(entry.quadrant_code);
          const archStyle = ARCHETYPE_PILL_STYLES[quad];
          const octConf = octantConfigs[quad] || octantConfigs["Q1-CAL"];
          const isMe = Boolean(targetSessionId && entry.id === targetSessionId);
          const barPct = computeScoreBarPercent(activeTab, entry, maxPoolVal);
          const footprint = formatResourceFootprint(entry);
          const calPct = `${((entry.metrics?.calibration_accuracy ?? 0.8) * 100).toFixed(0)}%`;
          const orderClass = top3.length === 3 ? theme.desktopOrder : "";
          const offsetClass = top3.length === 3 ? theme.heightOffset : "";

          return (
            <article
              key={`podium-${activeTab}-${entry.id}`}
              onClick={() => onOpenReport(entry.id)}
              className={`group relative rounded-[26px] p-4 sm:p-5 flex flex-col justify-between transition-all duration-200 cursor-pointer hover:-translate-y-1 ${theme.surface} ${orderClass} ${offsetClass}`}
            >
              {/* Top Row: Rank Crest + Subject Type Badge */}
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-mono font-black tracking-tight tabular-nums ${theme.crestBg}`}
                  >
                    <CrestIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{isEn ? theme.rankLabelEn : theme.rankLabelZh}</span>
                  </span>
                  {isMe && (
                    <span className="px-2 py-0.5 rounded-lg bg-stone-900 text-white dark:bg-[#CCFF00] dark:text-[#08080C] text-[10px] font-black">
                      {isEn ? "YOU" : "我"}
                    </span>
                  )}
                </div>

                <SubjectTypeBadge entry={entry} isEn={isEn} compact />
              </div>

              {/* Identity Cluster: Pure-Vector Archetype Bust + Name + Archetype Pill */}
              <div className="flex items-center gap-3.5 mb-4">
                <LeaderboardSubjectAvatar
                  entry={entry}
                  size="lg"
                  showAnimation={rankNum === 1}
                />

                <div className="min-w-0 flex-1 space-y-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenReport(entry.id);
                    }}
                    title={entry.name}
                    className="block w-full text-left font-black text-base sm:text-lg text-stone-950 dark:text-white truncate group-hover:underline decoration-2 underline-offset-4 cursor-pointer"
                  >
                    {entry.name}
                  </button>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold border ${archStyle.pill}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${archStyle.dot}`} />
                      <span>{octConf?.name || entry.role_title || quad}</span>
                    </span>
                  </div>

                  {(entry.model_name || footprint) && (
                    <div className="text-[11px] font-mono font-semibold text-stone-600 dark:text-slate-300 truncate">
                      {[entry.model_name, footprint]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  )}
                </div>
              </div>

              {/* Hero Score + Proportional Bar */}
              <div className="p-3 rounded-2xl bg-white/90 dark:bg-[#08080C]/85 border border-stone-900/15 dark:border-white/15 space-y-2 mb-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[11px] font-bold text-stone-600 dark:text-slate-300">
                    {isEn ? activeSpec.labelEn : activeSpec.labelZh}
                  </span>
                  <span className="text-2xl font-mono font-black text-stone-950 dark:text-[#CCFF00] tabular-nums tracking-tight">
                    {formatDimensionPrimaryScore(activeTab, entry)}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-stone-200 dark:bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${theme.barFill}`}
                    style={{ width: `${barPct}%` }}
                  />
                </div>
              </div>

              {/* Bottom 3-Metric Micro Strip + Duel / Report Action */}
              <div className="grid grid-cols-3 gap-2 text-center mb-3">
                <div className="p-2 rounded-xl bg-stone-100/80 dark:bg-[#12121C] border border-stone-900/10 dark:border-white/10">
                  <div className="text-[10px] font-bold text-stone-600 dark:text-slate-400">
                    D*
                  </div>
                  <div className="text-xs font-mono font-black text-stone-950 dark:text-white tabular-nums">
                    {(entry.metrics?.d_star ?? 0).toFixed(2)}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-stone-100/80 dark:bg-[#12121C] border border-stone-900/10 dark:border-white/10">
                  <div className="text-[10px] font-bold text-stone-600 dark:text-slate-400">
                    M_ratio
                  </div>
                  <div className="text-xs font-mono font-black text-stone-950 dark:text-white tabular-nums">
                    {(entry.metrics?.m_ratio ?? 0).toFixed(2)}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-stone-100/80 dark:bg-[#12121C] border border-stone-900/10 dark:border-white/10">
                  <div className="text-[10px] font-bold text-stone-600 dark:text-slate-400">
                    {activeTab === "calibration"
                      ? isEn
                        ? "Utility"
                        : "博弈分"
                      : isEn
                      ? "Calib"
                      : "校准"}
                  </div>
                  <div className="text-xs font-mono font-black text-stone-950 dark:text-white tabular-nums">
                    {activeTab === "calibration"
                      ? Math.round(entry.metrics?.formal_score ?? 0)
                      : calPct}
                  </div>
                </div>
              </div>

              {/* Footer Action Row */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-black text-stone-700 dark:text-slate-300 group-hover:text-stone-950 dark:group-hover:text-[#CCFF00]">
                  <span>{isEn ? "View Report" : "查看档案"}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>

                {targetSessionId && entry.id !== targetSessionId && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onStartDuel(targetSessionId, entry.id);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white dark:bg-[#12121C] hover:bg-[#FEF3C7] dark:hover:bg-[#CCFF00] text-stone-900 dark:text-white dark:hover:text-[#08080C] border border-stone-900 dark:border-white/25 text-[11px] font-black transition-colors cursor-pointer"
                  >
                    <Swords className="w-3 h-3" />
                    <span>{isEn ? "Duel" : "双星对决"}</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
