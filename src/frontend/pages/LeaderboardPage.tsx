import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Trophy, Sparkles, Compass } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { List, ListItem } from "@astryxdesign/core/List";
import { Section } from "@astryxdesign/core/Section";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useLocale } from "../contexts/LocaleContext";
import { useUser } from "../contexts/UserContext";
import { CognitiveNeighborhoodPanel } from "../components/analytics/CognitiveNeighborhoodPanel";
import { useCognitiveNeighborhood } from "../hooks/useCognitiveNeighborhood";
import { getOctantSectorConfigs } from "../constants/adminConstants";
import { getLastCompletedSession } from "../utils/sessionRoute";
import type {
  LeaderboardEntry,
  LeaderboardOverviewResponse,
  TOPSISLeaderboardEntry,
} from "../../backend/leaderboard";

interface LeaderboardPageProps {
  onNavigate?: (path: string) => void;
  initialSessionId?: string | null;
}

type LeaderboardTab =
  | "topsis"
  | "reasoning"
  | "metacognition"
  | "calibration"
  | "game_utility"
  | "efficiency";

function resolveTargetSessionIdFromLocation(): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search || "");
  const fromQuery = params.get("session_id") || params.get("id");
  if (fromQuery && fromQuery.trim()) return fromQuery.trim();

  const match = window.location.pathname.match(/^\/leaderboard\/([^/?#]+)/);
  if (match && match[1]) return decodeURIComponent(match[1]);

  return getLastCompletedSession()?.sessionId || null;
}

export const LeaderboardPage: React.FC<LeaderboardPageProps> = ({
  onNavigate,
  initialSessionId,
}) => {
  const { locale } = useLocale();
  const { user } = useUser();
  const isEn = String(locale).toLowerCase().startsWith("en");
  const octantConfigs = getOctantSectorConfigs(locale);

  const [targetSessionId, setTargetSessionId] = useState<string | null>(() =>
    initialSessionId !== undefined ? initialSessionId : resolveTargetSessionIdFromLocation()
  );
  const [activeTab, setActiveTab] = useState<LeaderboardTab>("topsis");
  const [overview, setOverview] = useState<LeaderboardOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const navigate = (path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else if (typeof window !== "undefined") {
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

  // Fetch TOPSIS & 5-dimension global leaderboard overview
  useEffect(() => {
    let cancelled = false;
    setOverviewLoading(true);
    setOverviewError(null);

    const query = new URLSearchParams({ lang: locale });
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
        if (!cancelled) setOverview(data);
      })
      .catch((err: any) => {
        if (!cancelled) setOverviewError(err?.message || "Failed to load leaderboard");
      })
      .finally(() => {
        if (!cancelled) setOverviewLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [targetSessionId, locale]);

  const neighborhood = useCognitiveNeighborhood(targetSessionId, locale);

  const activeEntries = useMemo<Array<LeaderboardEntry | TOPSISLeaderboardEntry>>(() => {
    if (!overview) return [];
    if (activeTab === "topsis") return overview.topsis_leaderboard || [];
    return overview.sub_leaderboards?.[activeTab] || [];
  }, [overview, activeTab]);

  const tabSpecs: Array<{ key: LeaderboardTab; labelEn: string; labelZh: string }> = [
    { key: "topsis", labelEn: "TOPSIS", labelZh: "TOPSIS 综合" },
    { key: "reasoning", labelEn: "D* Depth", labelZh: "推理深度" },
    { key: "metacognition", labelEn: "M_ratio", labelZh: "元认知" },
    { key: "calibration", labelEn: "Calibration", labelZh: "校准精度" },
    { key: "game_utility", labelEn: "Utility", labelZh: "博弈战绩" },
    { key: "efficiency", labelEn: "Efficiency", labelZh: "认知能效" },
  ];

  const formatEntryScore = (entry: LeaderboardEntry | TOPSISLeaderboardEntry): string => {
    if (activeTab === "topsis") {
      const tScore = (entry as TOPSISLeaderboardEntry).topsis_score ?? entry.score;
      return `TOPSIS ${tScore.toFixed(2)}`;
    }
    if (activeTab === "reasoning") return `D* ${(entry.metrics?.d_star ?? entry.score).toFixed(2)}`;
    if (activeTab === "metacognition") return `M ${(entry.metrics?.m_ratio ?? entry.score).toFixed(2)}`;
    if (activeTab === "calibration") return `Cal ${(entry.metrics?.calibration_accuracy ?? entry.score).toFixed(2)}`;
    if (activeTab === "game_utility") return `${Math.round(entry.metrics?.formal_score ?? entry.score)} pts`;
    return `EIR ${(entry.metrics?.eir ?? entry.score).toFixed(2)}`;
  };

  return (
    <VStack maxWidth={1024} paddingInline={4} paddingBlock={6} gap={6} width="100%">
      <HStack justify="between" align="center" wrap="wrap" gap={3} width="100%">
        <HStack gap={3} align="center">
          <Icon icon={Trophy} size="lg" color="accent" />
          <VStack gap={0.5}>
            <Heading level={2}>
              {isEn ? "Cognitive Leaderboard & Neighborhood" : "多维认知排行榜与 4D 邻域"}
            </Heading>
            <Text type="supporting" color="secondary">
              {isEn
                ? "Standalone ranking across TOPSIS composite scores, 5 psychometric dimensions, and your 4D KNN peers"
                : "独立全局排行榜：TOPSIS 综合排名、五大心理测量子榜与个人 4D 认知邻域百分位"}
            </Text>
          </VStack>
        </HStack>

        <HStack gap={2} wrap="wrap">
          {!user && (
            <Button
              size="md"
              variant="secondary"
              icon={<Icon icon={ArrowLeft} size="sm" />}
              label={isEn ? "Back Home" : "返回首页"}
              onClick={() => navigate("/")}
            />
          )}
          <Button
            size="md"
            variant="primary"
            icon={<Icon icon={Sparkles} size="sm" />}
            label={isEn ? "Start Assessment" : "开启新评测"}
            onClick={() => navigate("/test")}
          />
        </HStack>
      </HStack>

      {/* 1. Personal Percentile Ranks & 4D KNN Neighborhood */}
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
        <Banner
          status="info"
          title={isEn ? "Personal percentile & 4D peers not linked yet" : "尚未绑定个人评测样本"}
          description={
            isEn
              ? "Complete an assessment or open the leaderboard from any report to compute your personal percentile ranks and 15 closest 4D peers."
              : "完成一次评测或从任意评测报告进入排行榜，即可查看你的四维指标百分位与 15 位最近认知同伴。"
          }
          icon={<Icon icon={Compass} size="md" />}
        />
      )}

      {/* 2. Global Multi-Dimensional TOPSIS & Sub-Leaderboards */}
      <Section variant="section" padding={4}>
        <VStack gap={4} width="100%">
          <VStack gap={1}>
            <Heading level={3}>
              {isEn ? "Global Multi-Dimensional Leaderboard" : "全域多维认知排行榜"}
            </Heading>
            <Text type="supporting" color="secondary">
              {isEn
                ? "Switch between TOPSIS composite ranking and five orthogonal psychometric dimensions"
                : "切换查看 TOPSIS 综合评分榜及五个正交心理测量子榜单"}
            </Text>
          </VStack>

          <SegmentedControl
            label={isEn ? "Leaderboard Dimension" : "排行榜维度"}
            size="md"
            value={activeTab}
            onChange={(val) => setActiveTab(val as LeaderboardTab)}
          >
            {tabSpecs.map((tab) => (
              <SegmentedControlItem
                key={tab.key}
                value={tab.key}
                label={isEn ? tab.labelEn : tab.labelZh}
              />
            ))}
          </SegmentedControl>

          {overviewError && (
            <Banner
              status="warning"
              title={isEn ? "Leaderboard unavailable" : "排行榜加载失败"}
              description={overviewError}
            />
          )}

          {overviewLoading && !overview ? (
            <HStack gap={2} align="center" justify="center" padding={6}>
              <Spinner />
              <Text type="supporting" color="secondary">
                {isEn ? "Loading leaderboard standings..." : "正在加载多维榜单..."}
              </Text>
            </HStack>
          ) : activeEntries.length > 0 ? (
            <List density="balanced" hasDividers header={
              <Text type="label" weight="semibold">
                {isEn
                  ? `Top Ranked Subjects (${activeEntries.length})`
                  : `榜单排名 (共 ${activeEntries.length} 位)`}
              </Text>
            }>
              {activeEntries.slice(0, 30).map((entry) => {
                const octConf = octantConfigs[entry.quadrant_code || "Q1-CAL"];
                return (
                  <ListItem
                    key={`${activeTab}-${entry.id}`}
                    itemKey={entry.id}
                    isSelected={entry.id === targetSessionId}
                    onClick={() => navigate(`/report/${entry.id}`)}
                    startContent={
                      <Text type="code" weight="bold" hasTabularNumbers>
                        {`#${entry.rank}`}
                      </Text>
                    }
                    label={entry.name}
                    description={`${octConf?.name || entry.quadrant_code} · ${entry.role_title || entry.quadrant_code} · ${entry.subject_type}`}
                    endContent={
                      <Text type="code" size="xsm" hasTabularNumbers>
                        {formatEntryScore(entry)}
                      </Text>
                    }
                  />
                );
              })}
            </List>
          ) : (
            <Banner
              status="info"
              title={isEn ? "No leaderboard entries yet" : "暂无公开上榜记录"}
              description={
                isEn
                  ? "Public or anonymous completed assessments will appear here."
                  : "完成非私密评测后将自动进入全域认知排行榜。"
              }
            />
          )}
        </VStack>
      </Section>
    </VStack>
  );
};
