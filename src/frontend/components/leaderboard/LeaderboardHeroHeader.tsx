import React, { useState } from "react";
import {
  Trophy,
  User,
  Bot,
  Compass,
  Sparkles,
  LogIn,
  ArrowLeft,
  Menu,
  Brain,
  Eye,
  Crown,
} from "lucide-react";
import { useLocale } from "../../contexts/LocaleContext";
import { useUser } from "../../contexts/UserContext";
import { ThemeToggle } from "../ThemeToggle";
import { LanguageToggle } from "../LanguageToggle";
import { MobileNavDrawer } from "../layout/MobileNavDrawer";
import type {
  LeaderboardCohort,
  LeaderboardCohortSummary,
  LeaderboardEntry,
  TOPSISLeaderboardEntry,
} from "../../../backend/leaderboard";
import {
  DIMENSION_SPECS,
  formatDimensionPrimaryScore,
  type LeaderboardTab,
} from "./leaderboardConfig";

interface LeaderboardHeroHeaderProps {
  inAppLayout: boolean;
  cohort: LeaderboardCohort;
  onCohortChange: (next: LeaderboardCohort) => void;
  cohortCounts: LeaderboardCohortSummary;
  activeTab: LeaderboardTab;
  activeEntries: Array<LeaderboardEntry | TOPSISLeaderboardEntry>;
  onNavigate: (path: string) => void;
}

export const LeaderboardHeroHeader: React.FC<LeaderboardHeroHeaderProps> = ({
  inAppLayout,
  cohort,
  onCohortChange,
  cohortCounts,
  activeTab,
  activeEntries,
  onNavigate,
}) => {
  const { locale, t } = useLocale();
  const { user, openAuthModal } = useUser();
  const isEn = String(locale).toLowerCase().startsWith("en");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const activeSpec =
    DIMENSION_SPECS.find((s) => s.key === activeTab) || DIMENSION_SPECS[0];
  const leader = activeEntries[0] || null;

  const meanDStar =
    activeEntries.length > 0
      ? (
          activeEntries.reduce((acc, item) => acc + (item.metrics?.d_star ?? 0), 0) /
          activeEntries.length
        ).toFixed(2)
      : "--";
  const meanMRatio =
    activeEntries.length > 0
      ? (
          activeEntries.reduce((acc, item) => acc + (item.metrics?.m_ratio ?? 0), 0) /
          activeEntries.length
        ).toFixed(2)
      : "--";

  const cohortOptions: Array<{
    id: LeaderboardCohort;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
    activeStyle: string;
  }> = [
    {
      id: "all",
      label: isEn ? "Overall" : "总榜",
      count: cohortCounts.all,
      icon: Trophy,
      activeStyle:
        "bg-[#FBBF24] dark:bg-[#CCFF00] text-stone-950 dark:text-[#08080C] border-2 border-stone-900 dark:border-[#CCFF00] shadow-[0_2px_0_#1c1917] dark:shadow-[2px_2px_0px_#FFFFFF]",
    },
    {
      id: "human",
      label: isEn ? "Humans" : "人类",
      count: cohortCounts.human,
      icon: User,
      activeStyle:
        "bg-[#10B981] dark:bg-emerald-400 text-stone-950 dark:text-[#08080C] border-2 border-stone-900 dark:border-emerald-300 shadow-[0_2px_0_#1c1917] dark:shadow-[2px_2px_0px_#FFFFFF]",
    },
    {
      id: "agent",
      label: isEn ? "AI Agents" : "Agent",
      count: cohortCounts.agent,
      icon: Bot,
      activeStyle:
        "bg-[#38BDF8] dark:bg-[#38BDF8] text-stone-950 dark:text-[#08080C] border-2 border-stone-900 dark:border-sky-300 shadow-[0_2px_0_#1c1917] dark:shadow-[2px_2px_0px_#FFFFFF]",
    },
  ];

  return (
    <>
      {/* Standalone Guest Topbar when outside AppLayout */}
      {!inAppLayout && (
        <>
          <header className="sticky top-0 z-40 backdrop-blur-md bg-[#FFFDF8]/90 dark:bg-[#08080C]/95 border-b-2 border-stone-900/10 dark:border-white/15 px-4 sm:px-8 py-3">
            <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate("/");
                }}
                className="flex items-center gap-2.5 group cursor-pointer min-h-[44px] min-w-0"
              >
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-[#FBBF24] dark:bg-[#0E0E16] border-2 border-stone-900 dark:border-[#CCFF00] flex items-center justify-center shadow-[0_2.5px_0_#1c1917] dark:shadow-[2px_2px_0px_#CCFF00] group-hover:-translate-y-0.5 transition-transform shrink-0">
                  <Compass className="w-4 h-4 sm:w-5 sm:h-5 text-stone-950 dark:text-[#CCFF00]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black tracking-tight text-stone-900 dark:text-white truncate">
                    Self-Test · {isEn ? "Mind Matrix" : "思维星图"}
                  </div>
                  <div className="text-[10px] font-mono font-bold text-stone-600 dark:text-[#CCFF00] uppercase hidden sm:block truncate">
                    {isEn ? "Cognitive Arena & 4D Manifold" : "多维认知天梯榜与 4D 邻域"}
                  </div>
                </div>
              </a>

              <div className="flex items-center gap-2 shrink-0">
                <div className="hidden sm:flex items-center gap-2">
                  <ThemeToggle />
                  <LanguageToggle className="!bg-stone-900 dark:!bg-[#12121C] !border-2 !border-stone-900 dark:!border-white/25 !shadow-[0_2px_0_#1c1917] dark:!shadow-none" />
                </div>

                {!user && (
                  <button
                    type="button"
                    onClick={() => onNavigate("/")}
                    className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0E0E16] hover:bg-amber-50 dark:hover:bg-white/10 border-2 border-stone-900 dark:border-white/20 text-xs font-black text-stone-900 dark:text-white shadow-[0_2px_0_#1c1917] dark:shadow-none active:translate-y-0.5 transition-all cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{isEn ? "Back Home" : "返回首页"}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onNavigate("/test")}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#12121C] hover:bg-amber-50 dark:hover:bg-white/10 border-2 border-stone-900 dark:border-white/25 text-xs font-black text-stone-900 dark:text-white shadow-[0_2px_0_#1c1917] dark:shadow-none active:translate-y-0.5 transition-all cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-[#CCFF00]" />
                  <span>{isEn ? "Start Assessment" : "开启新评测"}</span>
                </button>

                {!user && (
                  <button
                    type="button"
                    onClick={openAuthModal}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-[#FBBF24] hover:bg-[#F59E0B] dark:bg-[#CCFF00] dark:hover:brightness-110 text-stone-950 dark:text-[#08080C] text-xs font-black border-2 border-stone-900 dark:border-[#CCFF00] shadow-[0_2.5px_0_#1c1917] dark:shadow-[2px_2px_0px_#FFFFFF] active:translate-y-0.5 transition-all cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>{t.auth?.signIn || (isEn ? "Sign In" : "登录")}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setMobileNavOpen(true)}
                  aria-label={isEn ? "Open navigation drawer" : "展开导航菜单"}
                  className="sm:hidden w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-white dark:bg-[#0E0E16] hover:bg-amber-50 dark:hover:bg-white/10 border-2 border-stone-900 dark:border-white/20 text-stone-950 dark:text-white flex items-center justify-center shadow-[0_2px_0_#1c1917] dark:shadow-none cursor-pointer"
                >
                  <Menu className="w-5 h-5" />
                </button>
              </div>
            </div>
          </header>

          <MobileNavDrawer
            isOpen={mobileNavOpen}
            onClose={() => setMobileNavOpen(false)}
            onNavigate={onNavigate}
          />
        </>
      )}

      {/* Hero Title + 3-Way Cohort Switcher + Cohort Telemetry Bar */}
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6 sm:pt-8 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className={`space-y-1.5 ${inAppLayout ? "pl-14 md:pl-0" : ""}`}>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-stone-950 dark:text-white flex items-center gap-3">
              <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#FBBF24] dark:bg-[#CCFF00] border-2 border-stone-900 dark:border-black flex items-center justify-center shadow-[0_3px_0_#1c1917] dark:shadow-[3px_3px_0px_#FFFFFF] shrink-0">
                <Trophy className="w-5 h-5 sm:w-6 sm:h-6 text-stone-950 dark:text-[#08080C]" />
              </span>
              <span>
                {isEn ? "Cognitive Leaderboard & Arena" : "多维认知天梯排行榜"}
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-slate-300 font-medium max-w-2xl leading-relaxed">
              {isEn
                ? "Cross-species TOPSIS composite standings, 5 orthogonal psychometric dimensions, and your 4D KNN cognitive neighborhood."
                : "人类与 AI Agent 同台对标：TOPSIS 五维理想解综合排名、五项心理测量子榜及个人 4D 流形近邻微簇。"}
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            {inAppLayout && <ThemeToggle />}
            {inAppLayout && (
              <button
                type="button"
                onClick={() => onNavigate("/test")}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-2xl bg-[#FBBF24] hover:bg-[#F59E0B] dark:bg-[#CCFF00] dark:hover:brightness-110 text-stone-950 dark:text-[#08080C] text-xs font-black border-2 border-stone-900 dark:border-[#CCFF00] shadow-[0_3px_0_#1c1917] dark:shadow-[3px_3px_0px_#FFFFFF] active:translate-y-0.5 transition-all cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>{isEn ? "Start Assessment" : "开启新评测"}</span>
              </button>
            )}
          </div>
        </div>

        {/* 3-Way Cohort Switcher + Compact Telemetry Strip */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 p-3 sm:p-4 rounded-[24px] bg-white dark:bg-[#0E0E16] border-2 border-stone-900 dark:border-white/20 shadow-[0_5px_0_#1c1917] dark:shadow-[4px_4px_0px_#CCFF00]">
          {/* 3-Way Cohort Switcher: 总榜 / 人类 / Agent */}
          <div
            role="radiogroup"
            aria-label={isEn ? "Subject Cohort Filter" : "排行榜受众群体切换"}
            className="inline-flex items-center p-1 rounded-2xl bg-[#FFFBEB] dark:bg-[#12121C] border-2 border-stone-900 dark:border-white/20 gap-1 w-full sm:w-auto overflow-x-auto"
          >
            {cohortOptions.map((opt) => {
              const IconComp = opt.icon;
              const isActive = cohort === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  data-cohort={opt.id}
                  onClick={() => onCohortChange(opt.id)}
                  className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer min-h-[40px] whitespace-nowrap ${
                    isActive
                      ? opt.activeStyle
                      : "text-stone-700 dark:text-slate-300 hover:text-stone-950 dark:hover:text-white hover:bg-amber-100/60 dark:hover:bg-white/10 border-2 border-transparent"
                  }`}
                >
                  <IconComp className="w-3.5 h-3.5 shrink-0" />
                  <span>{opt.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-black tabular-nums ${
                      isActive
                        ? "bg-stone-950/90 text-white dark:bg-[#08080C] dark:text-white"
                        : "bg-stone-200/80 dark:bg-white/10 text-stone-700 dark:text-slate-300"
                    }`}
                  >
                    {opt.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Inline Cohort Telemetry Strip */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFFDF8] dark:bg-[#12121C] border border-stone-900/20 dark:border-white/15">
              <Crown className="w-3.5 h-3.5 text-amber-600 dark:text-[#FBBF24] shrink-0" />
              <span className="text-stone-600 dark:text-slate-400 font-bold">
                {isEn ? activeSpec.shortLabelEn : activeSpec.shortLabelZh} #1
              </span>
              <span className="font-mono font-black text-stone-950 dark:text-white tabular-nums">
                {leader ? formatDimensionPrimaryScore(activeTab, leader) : "--"}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFFDF8] dark:bg-[#12121C] border border-stone-900/20 dark:border-white/15">
              <Brain className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span className="text-stone-600 dark:text-slate-400 font-bold">
                {isEn ? "Mean D*" : "平均 D*"}
              </span>
              <span className="font-mono font-black text-stone-950 dark:text-white tabular-nums">
                {meanDStar}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFFDF8] dark:bg-[#12121C] border border-stone-900/20 dark:border-white/15">
              <Eye className="w-3.5 h-3.5 text-sky-700 dark:text-[#38BDF8] shrink-0" />
              <span className="text-stone-600 dark:text-slate-400 font-bold">
                {isEn ? "Mean M" : "平均 M"}
              </span>
              <span className="font-mono font-black text-stone-950 dark:text-white tabular-nums">
                {meanMRatio}
              </span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
