import React, { useEffect, useMemo, useState } from "react";
import { Compass, RefreshCw, Sparkles, AlertTriangle } from "lucide-react";
import { Spinner } from "@astryxdesign/core/Spinner";
import { useLocale } from "../contexts/LocaleContext";
import { useUser } from "../contexts/UserContext";
import { CognitiveNeighborhoodPanel } from "../components/analytics/CognitiveNeighborhoodPanel";
import { useCognitiveNeighborhood } from "../hooks/useCognitiveNeighborhood";
import { getLastCompletedSession } from "../utils/sessionRoute";
import { AmbientManifoldBackdrop } from "../components/aesthetic/AmbientManifoldBackdrop";
import { LeaderboardHeroHeader } from "../components/leaderboard/LeaderboardHeroHeader";
import { LeaderboardPodium } from "../components/leaderboard/LeaderboardPodium";
import { LeaderboardTable } from "../components/leaderboard/LeaderboardTable";
import {
  sanitizeTabFromQuery,
  type LeaderboardTab,
} from "../components/leaderboard/leaderboardConfig";
import {
  normalizeLeaderboardCohort,
  type LeaderboardCohort,
  type LeaderboardCohortSummary,
  type LeaderboardEntry,
  type LeaderboardOverviewResponse,
  type TOPSISLeaderboardEntry,
} from "../../backend/leaderboard";

interface LeaderboardPageProps {
  inAppLayout?: boolean;
  onNavigate?: (path: string) => void;
  initialSessionId?: string | null;
}

function getLocationSearch(): string {
  if (typeof window === "undefined" || !window.location) return "";
  return window.location.search || "";
}

function getLocationPathname(): string {
  if (typeof window === "undefined" || !window.location) return "";
  return window.location.pathname || "";
}

function resolveTargetSessionIdFromLocation(): string | null {
  const search = getLocationSearch();
  if (search) {
    const params = new URLSearchParams(search);
    const fromQuery = params.get("session_id") || params.get("id");
    if (fromQuery && fromQuery.trim()) return fromQuery.trim();
  }

  const pathname = getLocationPathname();
  if (pathname) {
    const match = pathname.match(/^\/leaderboard\/([^/?#]+)/);
    if (match && match[1]) return decodeURIComponent(match[1]);
  }

  return getLastCompletedSession()?.sessionId || null;
}

function resolveInitialCohortFromLocation(): LeaderboardCohort {
  const search = getLocationSearch();
  if (!search) return "all";
  const params = new URLSearchParams(search);
  return normalizeLeaderboardCohort(params.get("cohort") || params.get("subject_type"));
}

function resolveInitialTabFromLocation(): LeaderboardTab {
  const search = getLocationSearch();
  if (!search) return "topsis";
  const params = new URLSearchParams(search);
  return sanitizeTabFromQuery(params.get("dim") || params.get("tab"));
}

export const LeaderboardPage: React.FC<LeaderboardPageProps> = ({
  inAppLayout = false,
  onNavigate,
  initialSessionId,
}) => {
  const { locale } = useLocale();
  const { user } = useUser();
  const isEn = String(locale).toLowerCase().startsWith("en");

  const [targetSessionId, setTargetSessionId] = useState<string | null>(() =>
    initialSessionId !== undefined
      ? initialSessionId
      : resolveTargetSessionIdFromLocation()
  );
  const [cohort, setCohort] = useState<LeaderboardCohort>(() =>
    resolveInitialCohortFromLocation()
  );
  const [activeTab, setActiveTab] = useState<LeaderboardTab>(() =>
    resolveInitialTabFromLocation()
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [archetypeFilter, setArchetypeFilter] = useState("ALL");

  const [overviewCache, setOverviewCache] = useState<
    Partial<Record<LeaderboardCohort, LeaderboardOverviewResponse>>
  >({});
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [retryCounter, setRetryCounter] = useState(0);

  const navigate = (path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else if (typeof window !== "undefined" && window.history?.pushState) {
      window.history.pushState({}, "", path);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  };

  // Sync URL session_id or load authenticated user's latest session if none specified
  useEffect(() => {
    if (initialSessionId !== undefined) {
      setTargetSessionId(initialSessionId);
      return;
    }
    const urlId = resolveTargetSessionIdFromLocation();
    if (urlId) {
      setTargetSessionId(urlId);
      return;
    }
    if (!user) return;

    let cancelled = false;
    fetch(`/api/me/sessions?lang=${encodeURIComponent(locale)}`, {
      headers: { Accept: "application/json" },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !json?.sessions?.length) return;
        const sorted = [...json.sessions].sort((a: any, b: any) => {
          const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
          const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
          return tb - ta;
        });
        if (sorted[0]?.id) {
          setTargetSessionId(sorted[0].id);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [initialSessionId, user, locale]);

  // Clear per-cohort cache when locale or targetSessionId changes
  useEffect(() => {
    setOverviewCache({});
  }, [locale, targetSessionId]);

  // Sync cohort & dimension state back into URL query params cleanly
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !window.location ||
      !window.history?.replaceState
    ) {
      return;
    }
    const pathname = window.location.pathname || "/leaderboard";
    if (!pathname.startsWith("/leaderboard")) return;
    const params = new URLSearchParams(window.location.search || "");
    if (cohort === "all") {
      params.delete("cohort");
      params.delete("subject_type");
    } else {
      params.set("cohort", cohort);
      params.delete("subject_type");
    }
    if (activeTab === "topsis") {
      params.delete("dim");
      params.delete("tab");
    } else {
      params.set("dim", activeTab);
      params.delete("tab");
    }
    const qs = params.toString();
    const nextUrl = qs ? `${pathname}?${qs}` : pathname;
    if (window.location.pathname + window.location.search !== nextUrl) {
      window.history.replaceState({}, "", nextUrl);
    }
  }, [cohort, activeTab]);

  // Fetch active cohort overview from /api/leaderboard/overview
  useEffect(() => {
    let cancelled = false;
    const cached = overviewCache[cohort];
    if (cached && retryCounter === 0) {
      setOverviewLoading(false);
    } else {
      setOverviewLoading(true);
    }
    setOverviewError(null);

    const query = new URLSearchParams({
      lang: locale,
      subject_type: cohort,
    });
    if (targetSessionId) query.set("current_session_id", targetSessionId);

    fetch(`/api/leaderboard/overview?${query.toString()}`, {
      headers: { "Accept-Language": locale },
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return (await res.json()) as LeaderboardOverviewResponse;
      })
      .then((data) => {
        if (!cancelled) {
          setOverviewCache((prev) => ({
            ...prev,
            [cohort]: data,
          }));
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setOverviewError(err?.message || "Failed to load leaderboard");
        }
      })
      .finally(() => {
        if (!cancelled) setOverviewLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [cohort, targetSessionId, locale, retryCounter]);

  // Preload 'all' cohort in background when landing directly on human/agent for cross-cohort benchmark
  useEffect(() => {
    if (cohort === "all" || overviewCache.all) return;
    let cancelled = false;
    const query = new URLSearchParams({
      lang: locale,
      subject_type: "all",
    });
    if (targetSessionId) query.set("current_session_id", targetSessionId);

    fetch(`/api/leaderboard/overview?${query.toString()}`, {
      headers: { "Accept-Language": locale },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: LeaderboardOverviewResponse | null) => {
        if (!cancelled && data) {
          setOverviewCache((prev) => ({ ...prev, all: data }));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [cohort, overviewCache.all, targetSessionId, locale]);

  const neighborhood = useCognitiveNeighborhood(targetSessionId, locale);

  const activeOverview = overviewCache[cohort] || null;
  const allOverview = overviewCache.all || activeOverview;

  const extractTabEntries = (
    ov: LeaderboardOverviewResponse | null,
    tab: LeaderboardTab
  ): Array<LeaderboardEntry | TOPSISLeaderboardEntry> => {
    if (!ov) return [];
    if (tab === "topsis") return ov.topsis_leaderboard || [];
    return ov.sub_leaderboards?.[tab] || [];
  };

  const activeEntries = useMemo(
    () => extractTabEntries(activeOverview, activeTab),
    [activeOverview, activeTab]
  );

  const allCohortEntries = useMemo(
    () => extractTabEntries(allOverview, activeTab),
    [allOverview, activeTab]
  );

  const cohortCounts: LeaderboardCohortSummary = useMemo(() => {
    if (activeOverview?.cohort_counts) return activeOverview.cohort_counts;
    if (allOverview?.cohort_counts) return allOverview.cohort_counts;
    const total = activeEntries.length;
    const humans = activeEntries.filter(
      (e) => String(e.subject_type || "HUMAN").toUpperCase() === "HUMAN"
    ).length;
    return {
      all: total,
      human: humans,
      agent: Math.max(0, total - humans),
    };
  }, [activeOverview, allOverview, activeEntries]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 || archetypeFilter !== "ALL";

  return (
    <div className="relative min-h-screen min-h-dvh bg-[#FFFDF8] dark:bg-[#08080C] text-stone-900 dark:text-white font-sans selection:bg-[#FBBF24] dark:selection:bg-[#CCFF00] selection:text-stone-950 dark:selection:text-[#08080C] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <AmbientManifoldBackdrop intensity="subtle" />

      <div className="relative z-10">
        <LeaderboardHeroHeader
          inAppLayout={inAppLayout}
          cohort={cohort}
          onCohortChange={setCohort}
          cohortCounts={cohortCounts}
          activeTab={activeTab}
          activeEntries={activeEntries}
          onNavigate={navigate}
        />

        <main className="w-full max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8">
          {/* Error Banner */}
          {overviewError && (
            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border-2 border-stone-900 dark:border-rose-400 shadow-[0_3px_0_#1c1917] dark:shadow-[3px_3px_0px_#FF3366] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs">
                <AlertTriangle className="w-5 h-5 text-rose-700 dark:text-rose-400 shrink-0" />
                <div>
                  <div className="font-black text-rose-950 dark:text-rose-300">
                    {isEn ? "Leaderboard unavailable" : "排行榜加载失败"}
                  </div>
                  <div className="text-rose-800 dark:text-rose-200 font-medium">
                    {overviewError}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRetryCounter((n) => n + 1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#08080C] border-2 border-stone-900 dark:border-rose-400 text-xs font-black text-stone-950 dark:text-white cursor-pointer self-start sm:self-auto"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isEn ? "Retry" : "重新加载"}</span>
              </button>
            </div>
          )}

          {/* Loading Skeleton */}
          {overviewLoading && !activeOverview ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[1, 2, 3].map((slot) => (
                  <div
                    key={slot}
                    className="h-52 rounded-[26px] bg-white/80 dark:bg-[#0E0E16] border-2 border-stone-900/15 dark:border-white/15 p-5 animate-pulse flex flex-col justify-between"
                  >
                    <div className="h-5 w-28 rounded-lg bg-stone-200 dark:bg-white/10" />
                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 rounded-2xl bg-stone-200 dark:bg-white/10" />
                      <div className="space-y-2 flex-1">
                        <div className="h-4 w-3/4 rounded bg-stone-200 dark:bg-white/10" />
                        <div className="h-3 w-1/2 rounded bg-stone-200 dark:bg-white/10" />
                      </div>
                    </div>
                    <div className="h-10 w-full rounded-xl bg-stone-200 dark:bg-white/10" />
                  </div>
                ))}
              </div>

              <div className="rounded-[28px] bg-white dark:bg-[#0E0E16] border-2 border-stone-900/20 dark:border-white/15 p-6 flex items-center justify-center gap-3">
                <Spinner size="sm" />
                <span className="text-xs font-bold text-stone-600 dark:text-slate-300">
                  {isEn ? "Loading leaderboard standings..." : "正在加载多维榜单数据..."}
                </span>
              </div>
            </div>
          ) : (
            <>
              {/* Top 3 Hero Podium (hidden while filtering so filtered rows stay immediate) */}
              {!hasActiveFilters && activeEntries.length > 0 && (
                <LeaderboardPodium
                  entries={activeEntries}
                  activeTab={activeTab}
                  targetSessionId={targetSessionId}
                  onOpenReport={(sid) => navigate(`/report/${sid}`)}
                  onStartDuel={(idA, idB) =>
                    navigate(`/duel/${encodeURIComponent(idA)}/${encodeURIComponent(idB)}`)
                  }
                />
              )}

              {/* Multi-Dimensional Sortable Table & Filters */}
              <LeaderboardTable
                entries={activeEntries}
                allCohortEntries={allCohortEntries}
                cohort={cohort}
                onCohortChange={setCohort}
                activeTab={activeTab}
                onTabChange={setActiveTab}
                targetSessionId={targetSessionId}
                searchQuery={searchQuery}
                onSearchQueryChange={setSearchQuery}
                archetypeFilter={archetypeFilter}
                onArchetypeFilterChange={setArchetypeFilter}
                onOpenReport={(sid) => navigate(`/report/${sid}`)}
                onStartDuel={(idA, idB) =>
                  navigate(`/duel/${encodeURIComponent(idA)}/${encodeURIComponent(idB)}`)
                }
                onStartAssessment={() => navigate("/test")}
              />
            </>
          )}

          {/* Personal Percentile Ranks & 4D KNN Neighborhood */}
          {targetSessionId ? (
            <CognitiveNeighborhoodPanel
              data={neighborhood.data}
              loading={neighborhood.loading}
              error={neighborhood.error}
              scope={neighborhood.scope}
              canUseFriendsScope={Boolean(user)}
              onScopeChange={neighborhood.setScope}
              onOpenReport={(peerSessionId) => navigate(`/report/${peerSessionId}`)}
            />
          ) : (
            <section className="rounded-[28px] bg-[#FFFBEB] dark:bg-[#0E0E16] border-2 border-stone-900 dark:border-white/20 shadow-[0_5px_0_#1c1917] dark:shadow-[4px_4px_0px_#CCFF00] p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-[#FBBF24] dark:bg-[#12121C] border-2 border-stone-900 dark:border-[#CCFF00] flex items-center justify-center shrink-0">
                  <Compass className="w-5 h-5 text-stone-950 dark:text-[#CCFF00]" />
                </div>
                <div className="space-y-0.5">
                  <div className="text-sm font-black text-stone-950 dark:text-white">
                    {isEn
                      ? "Personal percentile & 4D peers not linked yet"
                      : "尚未绑定个人评测样本"}
                  </div>
                  <p className="text-xs text-stone-700 dark:text-slate-300 font-medium leading-relaxed">
                    {isEn
                      ? "Complete an assessment or open the leaderboard from any report to compute your personal percentile ranks and 15 closest 4D peers."
                      : "完成一次评测或从任意评测报告进入排行榜，即可解锁你的四维指标百分位、榜单定位与 15 位最近认知同伴。"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate("/test")}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#FBBF24] hover:bg-[#F59E0B] dark:bg-[#CCFF00] dark:hover:brightness-110 text-stone-950 dark:text-[#08080C] text-xs font-black border-2 border-stone-900 dark:border-black shadow-[0_2px_0_#1c1917] dark:shadow-none cursor-pointer shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isEn ? "Take Assessment" : "立即开启评测"}</span>
              </button>
            </section>
          )}
        </main>
      </div>
    </div>
  );
};
