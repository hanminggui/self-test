import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  X,
  HelpCircle,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ArrowUpDown,
  Swords,
  Compass,
  RotateCcw,
  Sparkles,
  Crosshair,
  Terminal,
} from "lucide-react";
import { useLocale } from "../../contexts/LocaleContext";
import { getOctantSectorConfigs, getQuadrantPresets } from "../../constants/adminConstants";
import type {
  LeaderboardCohort,
  LeaderboardEntry,
  TOPSISLeaderboardEntry,
} from "../../../backend/leaderboard";
import {
  ARCHETYPE_PILL_STYLES,
  DIMENSION_SPECS,
  LeaderboardSubjectAvatar,
  SubjectTypeBadge,
  computeScoreBarPercent,
  estimateCrossCohortRank,
  extractDimensionNumericValue,
  formatDimensionPrimaryScore,
  formatResourceFootprint,
  isAgentEntry,
  type LeaderboardTab,
  type SortField,
} from "./leaderboardConfig";
import { normalizeQuadrantCode } from "../avatar/avatarTraits";

interface LeaderboardTableProps {
  entries: Array<LeaderboardEntry | TOPSISLeaderboardEntry>;
  allCohortEntries: Array<LeaderboardEntry | TOPSISLeaderboardEntry>;
  cohort: LeaderboardCohort;
  onCohortChange: (next: LeaderboardCohort) => void;
  activeTab: LeaderboardTab;
  onTabChange: (next: LeaderboardTab) => void;
  targetSessionId: string | null;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  archetypeFilter: string;
  onArchetypeFilterChange: (q: string) => void;
  onOpenReport: (sessionId: string) => void;
  onStartDuel: (sessionIdA: string, sessionIdB: string) => void;
  onStartAssessment: () => void;
}

type SortDirection = "ascending" | "descending";

const INITIAL_PAGE_LIMIT = 25;

export const LeaderboardTable: React.FC<LeaderboardTableProps> = ({
  entries,
  allCohortEntries,
  cohort,
  onCohortChange,
  activeTab,
  onTabChange,
  targetSessionId,
  searchQuery,
  onSearchQueryChange,
  archetypeFilter,
  onArchetypeFilterChange,
  onOpenReport,
  onStartDuel,
  onStartAssessment,
}) => {
  const { locale } = useLocale();
  const isEn = String(locale).toLowerCase().startsWith("en");
  const octantConfigs = getOctantSectorConfigs(locale);
  const quadrantPresets = getQuadrantPresets(locale);

  const [showMethodology, setShowMethodology] = useState(false);
  const [sortField, setSortField] = useState<SortField>("rank");
  const [sortDirection, setSortDirection] = useState<SortDirection>("ascending");
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_PAGE_LIMIT);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [sortAnnouncement, setSortAnnouncement] = useState("");

  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Reset table sort and pagination when dimension or cohort changes
  useEffect(() => {
    setSortField("rank");
    setSortDirection("ascending");
    setVisibleLimit(INITIAL_PAGE_LIMIT);
  }, [activeTab, cohort]);

  useEffect(() => {
    setVisibleLimit(INITIAL_PAGE_LIMIT);
  }, [searchQuery, archetypeFilter]);

  useEffect(() => {
    const activeButton = tabRefs.current[activeTab];
    if (activeButton && typeof activeButton.scrollIntoView === "function") {
      activeButton.scrollIntoView({
        block: "nearest",
        inline: "nearest",
      });
    }
  }, [activeTab]);

  const activeSpec =
    DIMENSION_SPECS.find((s) => s.key === activeTab) || DIMENSION_SPECS[0];

  const maxPoolVal = useMemo(() => {
    return entries.reduce(
      (max, item) => Math.max(max, extractDimensionNumericValue(activeTab, item)),
      0
    );
  }, [entries, activeTab]);

  // Filter entries by search query and archetype
  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (archetypeFilter !== "ALL") {
        const normCode = normalizeQuadrantCode(entry.quadrant_code);
        if (normCode !== archetypeFilter) return false;
      }
      if (!q) return true;
      const quad = normalizeQuadrantCode(entry.quadrant_code);
      const octName = octantConfigs[quad]?.name || "";
      const fields = [
        entry.name,
        entry.role_title,
        entry.quadrant_code,
        octName,
        entry.model_name || "",
        entry.thinking_effort || "",
      ];
      return fields.some((val) => val.toLowerCase().includes(q));
    });
  }, [entries, searchQuery, archetypeFilter, octantConfigs]);

  // Sort filtered entries
  const sortedEntries = useMemo(() => {
    const extractField = (entry: LeaderboardEntry | TOPSISLeaderboardEntry, field: SortField): number => {
      switch (field) {
        case "rank":
          return entry.rank;
        case "topsis":
          return entry.topsis_score ?? (activeTab === "topsis" ? entry.score : 0);
        case "d_star":
          return entry.metrics?.d_star ?? 0;
        case "m_ratio":
          return entry.metrics?.m_ratio ?? 0;
        case "calibration":
          return entry.metrics?.calibration_accuracy ?? 0;
        case "formal_score":
          return entry.metrics?.formal_score ?? 0;
        case "eir":
          return entry.metrics?.eir ?? 0;
      }
    };

    const factor = sortDirection === "ascending" ? 1 : -1;
    return [...filteredEntries].sort((a, b) => {
      const diff = extractField(a, sortField) - extractField(b, sortField);
      if (diff !== 0) return factor * diff;
      return a.rank - b.rank;
    });
  }, [filteredEntries, sortField, sortDirection, activeTab]);

  const displayedEntries = useMemo(
    () => sortedEntries.slice(0, visibleLimit),
    [sortedEntries, visibleLimit]
  );

  // Target session standing in current cohort and overall cohort
  const targetEntryInActive = useMemo(() => {
    if (!targetSessionId) return null;
    return entries.find((e) => e.id === targetSessionId) || null;
  }, [entries, targetSessionId]);

  const targetEntryInAll = useMemo(() => {
    if (!targetSessionId) return null;
    return allCohortEntries.find((e) => e.id === targetSessionId) || null;
  }, [allCohortEntries, targetSessionId]);

  const gapToNextRank = useMemo(() => {
    if (!targetEntryInActive || targetEntryInActive.rank <= 1) return null;
    const above = entries.find((e) => e.rank === targetEntryInActive.rank - 1);
    if (!above) return null;
    const diff =
      extractDimensionNumericValue(activeTab, above) -
      extractDimensionNumericValue(activeTab, targetEntryInActive);
    return {
      aboveRank: above.rank,
      diffText:
        activeTab === "calibration"
          ? `${(Math.max(0, diff) * 100).toFixed(1)}%`
          : activeTab === "game_utility"
          ? `${Math.max(0, Math.round(diff))} pts`
          : Math.max(0, diff).toFixed(2),
    };
  }, [targetEntryInActive, entries, activeTab]);

  const handleSort = (field: SortField, label: string) => {
    let nextDirection: SortDirection = field === "rank" ? "ascending" : "descending";
    if (sortField === field) {
      nextDirection = sortDirection === "ascending" ? "descending" : "ascending";
    }
    setSortField(field);
    setSortDirection(nextDirection);
    setSortAnnouncement(
      isEn
        ? `Sorted by ${label}, ${nextDirection}, ${sortedEntries.length} rows`
        : `已按 ${label}${nextDirection === "ascending" ? "升序" : "降序"}排列，共 ${sortedEntries.length} 条`
    );
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const keys = DIMENSION_SPECS.map((s) => s.key);
    const idx = keys.indexOf(activeTab);
    if (idx === -1) return;

    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % keys.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + keys.length) % keys.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = keys.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const nextKey = keys[nextIdx];
      onTabChange(nextKey);
      tabRefs.current[nextKey]?.focus();
    }
  };

  const handleLocateMyRow = () => {
    if (!targetEntryInActive) return;
    const idx = sortedEntries.findIndex((e) => e.id === targetEntryInActive.id);
    if (idx === -1) {
      onSearchQueryChange("");
      onArchetypeFilterChange("ALL");
    } else if (idx >= visibleLimit) {
      setVisibleLimit(idx + 5);
    }
    setHighlightedId(targetEntryInActive.id);
    setTimeout(() => {
      const el =
        document.getElementById(`lb-row-${targetEntryInActive.id}`) ||
        document.getElementById(`lb-card-${targetEntryInActive.id}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
    setTimeout(() => setHighlightedId(null), 2600);
  };

  const handleJumpNeighborhood = () => {
    document
      .getElementById("cognitive-neighborhood")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const hasActiveFilters = searchQuery.trim().length > 0 || archetypeFilter !== "ALL";

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown aria-hidden="true" className="w-3 h-3 opacity-45 shrink-0" />;
    }
    return sortDirection === "ascending" ? (
      <ChevronUp aria-hidden="true" className="w-3.5 h-3.5 text-amber-700 dark:text-[#CCFF00] shrink-0" />
    ) : (
      <ChevronDown aria-hidden="true" className="w-3.5 h-3.5 text-amber-700 dark:text-[#CCFF00] shrink-0" />
    );
  };

  const allMetricHeaders: Array<{ field: SortField; label: string }> = [
    { field: "topsis", label: "TOPSIS" },
    { field: "d_star", label: "D*" },
    { field: "m_ratio", label: "M_ratio" },
    { field: "calibration", label: isEn ? "Calib" : "校准" },
    { field: "formal_score", label: isEn ? "Utility" : "博弈分" },
    { field: "eir", label: "EIR" },
  ];
  const secondarySortableHeaders = allMetricHeaders.filter(
    (col) => col.field !== activeSpec.sortField
  );

  const renderSecondaryMetricCell = (
    field: SortField,
    entry: LeaderboardEntry | TOPSISLeaderboardEntry
  ): string => {
    switch (field) {
      case "topsis":
        return (entry.topsis_score ?? (activeTab === "topsis" ? entry.score : 0)).toFixed(2);
      case "d_star":
        return (entry.metrics?.d_star ?? 0).toFixed(2);
      case "m_ratio":
        return (entry.metrics?.m_ratio ?? 0).toFixed(2);
      case "calibration":
        return `${((entry.metrics?.calibration_accuracy ?? 0.8) * 100).toFixed(1)}%`;
      case "formal_score":
        return String(Math.round(entry.metrics?.formal_score ?? 0));
      case "eir":
        return (entry.metrics?.eir ?? 0).toFixed(2);
      default:
        return "--";
    }
  };

  return (
    <section
      aria-label={isEn ? "Global Multi-Dimensional Leaderboard" : "全域多维认知排行榜"}
      className="rounded-[28px] bg-white dark:bg-[#0E0E16] border-2 border-stone-900 dark:border-white/20 shadow-[0_6px_0_#1c1917] dark:shadow-[4px_4px_0px_#CCFF00] p-4 sm:p-6 space-y-4"
    >
      {/* 1. Section Heading + Methodology Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="space-y-0.5">
          <h2 className="text-lg sm:text-xl font-black text-stone-950 dark:text-white tracking-tight">
            {isEn ? "Global Multi-Dimensional Leaderboard" : "全域多维认知天梯明细"}
          </h2>
          <p className="text-xs text-stone-600 dark:text-slate-400 font-medium">
            {isEn
              ? "Switch dimensions or click any column header to sort; click a row to inspect the full cognitive report."
              : "切换五大心理测量维度或点击表头排序，点击任意席位即可查看完整认知档案。"}
          </p>
        </div>

        <button
          type="button"
          aria-expanded={showMethodology}
          onClick={() => setShowMethodology((prev) => !prev)}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFFBEB] dark:bg-[#12121C] hover:bg-amber-100 dark:hover:bg-white/10 border-2 border-stone-900 dark:border-white/20 text-xs font-bold text-stone-800 dark:text-slate-200 cursor-pointer transition-colors"
        >
          <HelpCircle className="w-3.5 h-3.5 text-amber-700 dark:text-[#CCFF00]" />
          <span>{isEn ? "Scoring Formula" : "评分指标说明"}</span>
        </button>
      </div>

      {showMethodology && (
        <div className="p-3.5 rounded-2xl bg-[#FFFBEB] dark:bg-[#12121C] border-2 border-stone-900 dark:border-[#CCFF00]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="space-y-0.5">
            <div className="font-black text-stone-950 dark:text-[#CCFF00]">
              {isEn ? activeSpec.labelEn : activeSpec.labelZh}
            </div>
            <p className="text-stone-700 dark:text-slate-300 font-medium leading-relaxed">
              {isEn ? activeSpec.descEn : activeSpec.descZh}
            </p>
          </div>
          <code className="px-2.5 py-1 rounded-xl bg-white dark:bg-[#08080C] border border-stone-900/20 dark:border-white/15 font-mono text-[11px] font-bold text-stone-900 dark:text-sky-300 shrink-0">
            {activeSpec.formula}
          </code>
        </div>
      )}

      {/* 2. Single-Row Accessible Dimension Tab Bar (never wraps!) */}
      <div
        role="tablist"
        aria-label={isEn ? "Leaderboard Dimension" : "排行榜维度"}
        onKeyDown={handleTabKeyDown}
        className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1.5 border-b-2 border-stone-900/10 dark:border-white/10"
      >
        {DIMENSION_SPECS.map((spec) => {
          const IconComp = spec.icon;
          const isSelected = activeTab === spec.key;
          return (
            <button
              key={spec.key}
              ref={(el) => {
                tabRefs.current[spec.key] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onTabChange(spec.key)}
              className={`relative flex-none inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-black whitespace-nowrap transition-all cursor-pointer min-h-[38px] sm:min-h-[40px] ${
                isSelected
                  ? "bg-[#FBBF24] dark:bg-[#CCFF00] text-stone-950 dark:text-[#08080C] border-2 border-stone-900 dark:border-[#CCFF00] shadow-[0_2px_0_#1c1917] dark:shadow-[2px_2px_0px_#FFFFFF] after:content-[''] after:absolute after:inset-x-2 after:-bottom-2 after:border-b-[3px] after:border-stone-950 dark:after:border-[#CCFF00]"
                  : "bg-[#FFFDF8] dark:bg-[#12121C] text-stone-700 dark:text-slate-300 hover:text-stone-950 dark:hover:text-white hover:bg-amber-50 dark:hover:bg-white/10 border-2 border-stone-900/15 dark:border-white/15"
              }`}
            >
              <IconComp className="w-3.5 h-3.5 shrink-0" />
              <span>{isEn ? spec.labelEn : spec.labelZh}</span>
            </button>
          );
        })}
      </div>

      {/* 3. Anchored Your Standing / Cross-Cohort Benchmark Strip */}
      {targetEntryInActive ? (
        <div className="p-3.5 rounded-2xl bg-[#FEF3C7] dark:bg-[#12160a] border-2 border-stone-900 dark:border-[#CCFF00] shadow-[0_3px_0_#1c1917] dark:shadow-[3px_3px_0px_#CCFF00] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <LeaderboardSubjectAvatar entry={targetEntryInActive} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-black text-stone-950 dark:text-[#CCFF00] font-mono tabular-nums">
                  {isEn
                    ? `Your Rank #${targetEntryInActive.rank} / ${entries.length}`
                    : `我的当前席位 #${targetEntryInActive.rank} / ${entries.length}`}
                </span>
                <span className="text-xs font-black text-stone-900 dark:text-white truncate">
                  {targetEntryInActive.name}
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-[#08080C] border border-stone-900/30 dark:border-white/20 text-[11px] font-mono font-black text-stone-950 dark:text-white tabular-nums">
                  {formatDimensionPrimaryScore(activeTab, targetEntryInActive)}
                </span>
              </div>
              <div className="text-[11px] text-stone-700 dark:text-slate-300 font-bold mt-0.5">
                {gapToNextRank
                  ? isEn
                    ? `${gapToNextRank.diffText} behind #${gapToNextRank.aboveRank}`
                    : `距离第 #${gapToNextRank.aboveRank} 名仅差 ${gapToNextRank.diffText}`
                  : isEn
                  ? "Currently leading this cohort!"
                  : "当前正领跑该榜单第一位"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={handleLocateMyRow}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white dark:bg-[#08080C] hover:bg-amber-50 dark:hover:bg-white/10 border-2 border-stone-900 dark:border-white/25 text-xs font-black text-stone-900 dark:text-white cursor-pointer"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>{isEn ? "Locate Row" : "定位我的席位"}</span>
            </button>
            <button
              type="button"
              onClick={handleJumpNeighborhood}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white dark:bg-[#08080C] hover:bg-amber-50 dark:hover:bg-white/10 border-2 border-stone-900 dark:border-white/25 text-xs font-black text-stone-900 dark:text-white cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>{isEn ? "4D Peers" : "4D 邻域"}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenReport(targetEntryInActive.id)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-stone-900 text-white dark:bg-[#CCFF00] dark:text-[#08080C] border-2 border-stone-900 dark:border-black text-xs font-black cursor-pointer"
            >
              <span>{isEn ? "My Report" : "查看报告"}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : targetEntryInAll && entries.length > 0 ? (
        <div className="p-3.5 rounded-2xl bg-[#F0F9FF] dark:bg-[#0b1622] border-2 border-stone-900 dark:border-[#38BDF8]/60 shadow-[0_3px_0_#1c1917] dark:shadow-[3px_3px_0px_#38BDF8] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <LeaderboardSubjectAvatar entry={targetEntryInAll} size="sm" />
            <div className="min-w-0">
              <div className="text-xs font-black text-stone-950 dark:text-white flex items-center gap-2 flex-wrap">
                <span>
                  {isEn ? "Cross-Cohort Benchmark:" : "跨群体参考对标："}
                </span>
                <span className="font-mono text-sky-900 dark:text-[#38BDF8] tabular-nums">
                  {isEn
                    ? `Overall #${targetEntryInAll.rank} · Estimated #${estimateCrossCohortRank(
                        targetEntryInAll,
                        entries,
                        activeTab
                      )} in this cohort`
                    : `你在总榜第 #${targetEntryInAll.rank} · 置入当前榜约第 #${estimateCrossCohortRank(
                        targetEntryInAll,
                        entries,
                        activeTab
                      )} 水平`}
                </span>
              </div>
              <div className="text-[11px] text-stone-700 dark:text-slate-300 font-medium mt-0.5">
                {isEn
                  ? `${targetEntryInAll.name} · ${formatDimensionPrimaryScore(activeTab, targetEntryInAll)}`
                  : `${targetEntryInAll.name} · 当前维度得分 ${formatDimensionPrimaryScore(
                      activeTab,
                      targetEntryInAll
                    )}`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                onCohortChange(isAgentEntry(targetEntryInAll) ? "agent" : "human")
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#08080C] border-2 border-stone-900 dark:border-[#38BDF8] text-xs font-black text-stone-950 dark:text-[#38BDF8] cursor-pointer"
            >
              <span>
                {isAgentEntry(targetEntryInAll)
                  ? isEn
                    ? "Switch to Agents"
                    : "切回 Agent 榜"
                  : isEn
                  ? "Switch to Humans"
                  : "切回人类榜"}
              </span>
            </button>
          </div>
        </div>
      ) : null}

      {/* 4. Search & Archetype Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-stone-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder={
                isEn
                  ? "Search explorer, model, or archetype..."
                  : "搜索用户名、模型名称或认知化身..."
              }
              aria-label={isEn ? "Search leaderboard" : "搜索排行榜受测者"}
              className="w-full min-h-[40px] pl-9 pr-8 py-2 rounded-xl bg-[#FFFDF8] dark:bg-[#12121C] border-2 border-stone-900/30 dark:border-white/20 focus:border-stone-900 dark:focus:border-[#CCFF00] text-xs font-bold text-stone-950 dark:text-white placeholder:text-stone-500 dark:placeholder:text-slate-400 outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchQueryChange("")}
                aria-label={isEn ? "Clear search" : "清空搜索"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-950 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Archetype Dropdown */}
          <select
            value={archetypeFilter}
            onChange={(e) => onArchetypeFilterChange(e.target.value)}
            aria-label={isEn ? "Filter by archetype" : "按认知化身筛选"}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-[#FFFDF8] dark:bg-[#12121C] border-2 border-stone-900/30 dark:border-white/20 focus:border-stone-900 dark:focus:border-[#CCFF00] text-xs font-bold text-stone-950 dark:text-white outline-none cursor-pointer"
          >
            <option value="ALL">
              {isEn ? "All 8 Archetypes" : "全部八大化身流派"}
            </option>
            {quadrantPresets.map((preset) => (
              <option key={preset.code} value={preset.code}>
                {preset.code} · {preset.defaultTitle}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 text-xs">
          <span className="font-mono font-bold text-stone-600 dark:text-slate-400 tabular-nums">
            {isEn
              ? `Showing ${sortedEntries.length} / ${entries.length}`
              : `当前展示 ${sortedEntries.length} / ${entries.length} 位`}
          </span>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                onSearchQueryChange("");
                onArchetypeFilterChange("ALL");
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-white/10 hover:bg-amber-100 dark:hover:bg-white/20 text-xs font-black text-stone-900 dark:text-white cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{isEn ? "Reset" : "重置"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Screen reader status announcement for sorting */}
      <div role="status" className="sr-only">
        {sortAnnouncement}
      </div>

      {/* 5. Empty State or Table + Mobile Cards */}
      {sortedEntries.length === 0 ? (
        <div className="p-8 rounded-2xl bg-[#FFFBEB] dark:bg-[#12121C] border-2 border-dashed border-stone-900/30 dark:border-white/20 text-center space-y-3">
          {hasActiveFilters ? (
            <>
              <div className="text-sm font-black text-stone-950 dark:text-white">
                {isEn
                  ? "No subjects match your current filters"
                  : "未找到符合当前筛选条件的受测者"}
              </div>
              <p className="text-xs text-stone-600 dark:text-slate-400 font-medium">
                {isEn
                  ? "Try clearing the search query or switching back to all 8 cognitive archetypes."
                  : "请尝试清空搜索关键词或重置认知化身流派筛选。"}
              </p>
              <button
                type="button"
                onClick={() => {
                  onSearchQueryChange("");
                  onArchetypeFilterChange("ALL");
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FBBF24] dark:bg-[#CCFF00] text-stone-950 dark:text-[#08080C] text-xs font-black border-2 border-stone-900 dark:border-black cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isEn ? "Reset All Filters" : "重置全部筛选"}</span>
              </button>
            </>
          ) : cohort === "agent" ? (
            <>
              <div className="text-sm font-black text-stone-950 dark:text-white flex items-center justify-center gap-2">
                <Terminal className="w-4 h-4 text-sky-600 dark:text-[#38BDF8]" />
                <span>
                  {isEn ? "No AI Agent evaluations recorded yet" : "暂无公开 AI Agent 评测上榜"}
                </span>
              </div>
              <p className="text-xs text-stone-600 dark:text-slate-400 font-medium max-w-md mx-auto">
                {isEn
                  ? "Run the deterministic CLI agent harness (bun run agent-eval) to benchmark LLMs on identical metacognitive trials."
                  : "运行 CLI 评测驱动（bun run agent-eval）即可将主流大模型的推理与元认知表现写入 Agent 天梯榜。"}
              </p>
              <button
                type="button"
                onClick={() => onCohortChange("all")}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white dark:bg-[#08080C] text-stone-950 dark:text-white text-xs font-black border-2 border-stone-900 dark:border-white/25 cursor-pointer"
              >
                <span>{isEn ? "View Overall Leaderboard" : "切回总榜查看"}</span>
              </button>
            </>
          ) : (
            <>
              <div className="text-sm font-black text-stone-950 dark:text-white">
                {isEn ? "No leaderboard entries yet" : "暂无公开上榜记录"}
              </div>
              <p className="text-xs text-stone-600 dark:text-slate-400 font-medium">
                {isEn
                  ? "Public or anonymous completed assessments appear here automatically."
                  : "完成非私密认知评测后将自动进入全域多维排行榜。"}
              </p>
              <button
                type="button"
                onClick={onStartAssessment}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FBBF24] dark:bg-[#CCFF00] text-stone-950 dark:text-[#08080C] text-xs font-black border-2 border-stone-900 dark:border-black cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isEn ? "Start Assessment" : "开启首次评测"}</span>
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Semantic Sortable Data Table */}
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="leaderboard-table-caption"
            className="hidden md:block overflow-x-auto rounded-2xl border-2 border-stone-900/15 dark:border-white/15 bg-[#FFFDF8] dark:bg-[#08080C]"
          >
            <table className="w-full min-w-[820px] border-collapse text-left">
              <caption id="leaderboard-table-caption" className="sr-only">
                {isEn
                  ? `Global Multi-Dimensional Leaderboard (${cohort}, ${activeSpec.labelEn})`
                  : `全域多维认知排行榜 (${cohort}, ${activeSpec.labelZh})`}
              </caption>

              <thead className="sticky top-0 z-10 bg-[#FFFBEB] dark:bg-[#12121C] border-b-2 border-stone-900/15 dark:border-white/15 text-[11px] font-black uppercase tracking-wider text-stone-700 dark:text-slate-300">
                <tr>
                  <th
                    scope="col"
                    aria-sort={sortField === "rank" ? sortDirection : undefined}
                    className="w-16"
                  >
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() => handleSort("rank", isEn ? "Rank" : "排名")}
                      className="w-full px-3 py-3 flex items-center gap-1 text-left font-black cursor-pointer hover:text-stone-950 dark:hover:text-[#CCFF00]"
                    >
                      <span>#</span>
                      {renderSortIcon("rank")}
                    </button>
                  </th>

                  <th scope="col" className="px-3 py-3 font-black">
                    {isEn ? "Subject" : "受测者"}
                  </th>

                  <th scope="col" className="px-3 py-3 font-black">
                    {isEn ? "Archetype" : "认知化身"}
                  </th>

                  <th
                    scope="col"
                    aria-sort={sortField === activeSpec.sortField ? sortDirection : undefined}
                    className="text-right"
                  >
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() =>
                        handleSort(
                          activeSpec.sortField,
                          isEn ? activeSpec.shortLabelEn : activeSpec.shortLabelZh
                        )
                      }
                      className="w-full px-3 py-3 flex items-center justify-end gap-1 font-black text-stone-950 dark:text-[#CCFF00] cursor-pointer hover:underline"
                    >
                      <span>{isEn ? activeSpec.shortLabelEn : activeSpec.shortLabelZh}</span>
                      {renderSortIcon(activeSpec.sortField)}
                    </button>
                  </th>

                  {secondarySortableHeaders.map((col) => (
                    <th
                      key={col.field}
                      scope="col"
                      aria-sort={sortField === col.field ? sortDirection : undefined}
                      className="text-right"
                    >
                      <button
                        type="button"
                        aria-description="Sortable"
                        onClick={() => handleSort(col.field, col.label)}
                        className="w-full px-3 py-3 flex items-center justify-end gap-1 font-black cursor-pointer hover:text-stone-950 dark:hover:text-[#CCFF00]"
                      >
                        <span>{col.label}</span>
                        {renderSortIcon(col.field)}
                      </button>
                    </th>
                  ))}

                  <th scope="col" className="px-3 py-3 text-right font-black w-20">
                    <span className="sr-only">{isEn ? "Actions" : "操作"}</span>
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-stone-900/10 dark:divide-white/10 text-xs">
                {displayedEntries.map((entry) => {
                  const quad = normalizeQuadrantCode(entry.quadrant_code);
                  const archStyle = ARCHETYPE_PILL_STYLES[quad];
                  const octConf = octantConfigs[quad] || octantConfigs["Q1-CAL"];
                  const isMe = Boolean(targetSessionId && entry.id === targetSessionId);
                  const isPulsed = highlightedId === entry.id;
                  const barPct = computeScoreBarPercent(activeTab, entry, maxPoolVal);
                  const footprint = formatResourceFootprint(entry);

                  return (
                    <tr
                      key={`row-${activeTab}-${entry.id}`}
                      id={`lb-row-${entry.id}`}
                      onClick={() => onOpenReport(entry.id)}
                      className={`group cursor-pointer transition-colors ${
                        isMe
                          ? "bg-[#FEF3C7]/75 dark:bg-[#CCFF00]/12 hover:bg-[#FEF3C7] dark:hover:bg-[#CCFF00]/18"
                          : "hover:bg-amber-50/80 dark:hover:bg-white/[0.04]"
                      } ${isPulsed ? "ring-2 ring-inset ring-stone-900 dark:ring-[#CCFF00]" : ""}`}
                    >
                      {/* Rank */}
                      <td className="px-3 py-3 font-mono font-black tabular-nums whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-center min-w-[28px] h-7 px-1.5 rounded-lg text-xs ${
                            entry.rank === 1
                              ? "bg-[#FBBF24] text-stone-950 border border-stone-900 dark:border-black"
                              : entry.rank === 2
                              ? "bg-slate-200 text-stone-950 border border-stone-900/50"
                              : entry.rank === 3
                              ? "bg-orange-300 text-stone-950 border border-stone-900/50"
                              : "text-stone-700 dark:text-slate-300"
                          }`}
                        >
                          {entry.rank}
                        </span>
                      </td>

                      {/* Subject Identity */}
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <LeaderboardSubjectAvatar entry={entry} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenReport(entry.id);
                                }}
                                title={entry.name}
                                className="font-black text-stone-950 dark:text-white truncate max-w-[180px] group-hover:underline decoration-2 underline-offset-2 cursor-pointer text-left"
                              >
                                {entry.name}
                              </button>
                              <SubjectTypeBadge entry={entry} isEn={isEn} compact />
                              {isMe && (
                                <span className="px-1.5 py-0.5 rounded-md bg-stone-900 text-white dark:bg-[#CCFF00] dark:text-[#08080C] text-[10px] font-black">
                                  {isEn ? "YOU" : "我"}
                                </span>
                              )}
                            </div>
                            {(entry.model_name || entry.thinking_effort || footprint) && (
                              <div className="text-[10px] font-mono text-stone-600 dark:text-slate-400 truncate mt-0.5">
                                {[entry.model_name, entry.thinking_effort, footprint]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Archetype */}
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[11px] font-bold border ${archStyle.pill}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${archStyle.dot}`} />
                          <span>{octConf?.name || entry.role_title || quad}</span>
                        </span>
                      </td>

                      {/* Active Dimension Primary Score + Inline Bar */}
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end gap-1 min-w-[84px]">
                          <span className="font-mono font-black text-sm text-stone-950 dark:text-[#CCFF00] tabular-nums">
                            {formatDimensionPrimaryScore(activeTab, entry)}
                          </span>
                          <div className="w-20 h-1.5 rounded-full bg-stone-200 dark:bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-amber-500 dark:bg-[#CCFF00]"
                              style={{ width: `${barPct}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Secondary Orthogonal Metrics */}
                      {secondarySortableHeaders.map((col) => (
                        <td
                          key={`${entry.id}-${col.field}`}
                          className="px-3 py-3 text-right font-mono font-bold text-stone-800 dark:text-slate-200 tabular-nums whitespace-nowrap"
                        >
                          {renderSecondaryMetricCell(col.field, entry)}
                        </td>
                      ))}

                      {/* Row Actions */}
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          {targetSessionId && entry.id !== targetSessionId && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onStartDuel(targetSessionId, entry.id);
                              }}
                              title={isEn ? "Cognitive Twin Duel" : "发起双星对决"}
                              aria-label={isEn ? `Duel ${entry.name}` : `与 ${entry.name} 双星对决`}
                              className="w-8 h-8 rounded-lg bg-white dark:bg-[#12121C] hover:bg-[#FEF3C7] dark:hover:bg-[#CCFF00] text-stone-700 dark:text-slate-300 dark:hover:text-[#08080C] border border-stone-900/25 dark:border-white/20 inline-flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Swords className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <ChevronRight className="w-4 h-4 text-stone-400 group-hover:text-stone-950 dark:group-hover:text-[#CCFF00] transition-colors" />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Compact Cards (< md) */}
          <div className="md:hidden space-y-2.5">
            {displayedEntries.map((entry) => {
              const quad = normalizeQuadrantCode(entry.quadrant_code);
              const archStyle = ARCHETYPE_PILL_STYLES[quad];
              const octConf = octantConfigs[quad] || octantConfigs["Q1-CAL"];
              const isMe = Boolean(targetSessionId && entry.id === targetSessionId);
              const isPulsed = highlightedId === entry.id;
              const footprint = formatResourceFootprint(entry);
              const calPct = `${(
                (entry.metrics?.calibration_accuracy ?? 0.8) * 100
              ).toFixed(0)}%`;

              return (
                <article
                  key={`card-${activeTab}-${entry.id}`}
                  id={`lb-card-${entry.id}`}
                  onClick={() => onOpenReport(entry.id)}
                  className={`p-3.5 rounded-2xl border-2 transition-colors cursor-pointer space-y-2.5 ${
                    isMe
                      ? "bg-[#FEF3C7] dark:bg-[#12160a] border-stone-900 dark:border-[#CCFF00]"
                      : "bg-[#FFFDF8] dark:bg-[#12121C] border-stone-900/20 dark:border-white/15"
                  } ${isPulsed ? "ring-2 ring-stone-900 dark:ring-[#CCFF00]" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`inline-flex items-center justify-center min-w-[26px] h-7 px-1.5 rounded-lg font-mono text-xs font-black tabular-nums shrink-0 ${
                          entry.rank === 1
                            ? "bg-[#FBBF24] text-stone-950 border border-stone-900"
                            : entry.rank === 2
                            ? "bg-slate-200 text-stone-950 border border-stone-900/40"
                            : entry.rank === 3
                            ? "bg-orange-300 text-stone-950 border border-stone-900/40"
                            : "bg-stone-100 dark:bg-white/10 text-stone-800 dark:text-slate-200"
                        }`}
                      >
                        #{entry.rank}
                      </span>

                      <LeaderboardSubjectAvatar entry={entry} size="sm" />

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-black text-stone-950 dark:text-white truncate max-w-[130px]">
                            {entry.name}
                          </span>
                          <SubjectTypeBadge entry={entry} isEn={isEn} compact />
                          {isMe && (
                            <span className="px-1.5 py-0.5 rounded bg-stone-900 text-white dark:bg-[#CCFF00] dark:text-[#08080C] text-[10px] font-black">
                              {isEn ? "YOU" : "我"}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${archStyle.pill}`}
                          >
                            {octConf?.name || entry.role_title || quad}
                          </span>
                          {footprint && (
                            <span className="text-[10px] font-mono text-stone-600 dark:text-slate-400">
                              {footprint}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-[10px] font-bold text-stone-600 dark:text-slate-400">
                        {isEn ? activeSpec.shortLabelEn : activeSpec.shortLabelZh}
                      </div>
                      <div className="text-sm font-mono font-black text-stone-950 dark:text-[#CCFF00] tabular-nums">
                        {formatDimensionPrimaryScore(activeTab, entry)}
                      </div>
                    </div>
                  </div>

                  {/* 4-cell compact metric strip */}
                  <div className="grid grid-cols-4 gap-1.5 text-center">
                    <div className="py-1.5 px-1 rounded-xl bg-white dark:bg-[#08080C] border border-stone-900/10 dark:border-white/10">
                      <div className="text-[10px] text-stone-600 dark:text-slate-400 font-bold">
                        D*
                      </div>
                      <div className="text-[11px] font-mono font-black text-stone-950 dark:text-white tabular-nums">
                        {(entry.metrics?.d_star ?? 0).toFixed(2)}
                      </div>
                    </div>
                    <div className="py-1.5 px-1 rounded-xl bg-white dark:bg-[#08080C] border border-stone-900/10 dark:border-white/10">
                      <div className="text-[10px] text-stone-600 dark:text-slate-400 font-bold">
                        M
                      </div>
                      <div className="text-[11px] font-mono font-black text-stone-950 dark:text-white tabular-nums">
                        {(entry.metrics?.m_ratio ?? 0).toFixed(2)}
                      </div>
                    </div>
                    <div className="py-1.5 px-1 rounded-xl bg-white dark:bg-[#08080C] border border-stone-900/10 dark:border-white/10">
                      <div className="text-[10px] text-stone-600 dark:text-slate-400 font-bold">
                        {isEn ? "Cal" : "校准"}
                      </div>
                      <div className="text-[11px] font-mono font-black text-stone-950 dark:text-white tabular-nums">
                        {calPct}
                      </div>
                    </div>
                    <div className="py-1.5 px-1 rounded-xl bg-white dark:bg-[#08080C] border border-stone-900/10 dark:border-white/10">
                      <div className="text-[10px] text-stone-600 dark:text-slate-400 font-bold">
                        EIR
                      </div>
                      <div className="text-[11px] font-mono font-black text-stone-950 dark:text-white tabular-nums">
                        {(entry.metrics?.eir ?? 0).toFixed(1)}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Expand More Pagination */}
          {sortedEntries.length > visibleLimit && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + 30)}
                className="inline-flex items-center gap-2 min-h-[40px] px-5 py-2 rounded-2xl bg-[#FFFBEB] dark:bg-[#12121C] hover:bg-amber-100 dark:hover:bg-white/10 border-2 border-stone-900 dark:border-white/25 text-xs font-black text-stone-950 dark:text-white shadow-[0_3px_0_#1c1917] dark:shadow-none active:translate-y-0.5 transition-all cursor-pointer"
              >
                <span>
                  {isEn
                    ? `Show More (${sortedEntries.length - visibleLimit} remaining)`
                    : `展开更多榜单（剩余 ${sortedEntries.length - visibleLimit} 位）`}
                </span>
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
};
