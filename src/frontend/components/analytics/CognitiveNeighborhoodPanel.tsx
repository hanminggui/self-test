import React from "react";
import { Users, Globe } from "lucide-react";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Banner } from "@astryxdesign/core/Banner";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { List, ListItem } from "@astryxdesign/core/List";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Section } from "@astryxdesign/core/Section";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useLocale } from "../../contexts/LocaleContext";
import { getOctantSectorConfigs } from "../../constants/adminConstants";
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
    <Section variant="section" padding={4}>
      <VStack gap={4} width="100%">
        <HStack justify="between" align="center" wrap="wrap" gap={3} width="100%">
          <VStack gap={1}>
            <Heading level={3}>
              {isEn ? "Cognitive Neighborhood & Percentile Ranks" : "4D 认知邻域与同行百分位"}
            </Heading>
            <Text type="supporting" color="secondary">
              {data
                ? isEn
                  ? `Compared against ${data.population_size} distinct peers · Showing ${data.neighbors.length} nearest 4D manifold neighbors`
                  : `基于 ${data.population_size} 位独立受测者计算 · 展示 4D 流形最近的 ${data.neighbors.length} 位同伴`
                : isEn
                ? "Percentile standings and 15-peer 4D Euclidean neighborhood"
                : "核心心理测量指标百分位排名与 4D 欧氏空间 15 近邻微簇"}
            </Text>
          </VStack>

          {canUseFriendsScope && (
            <SegmentedControl
              label={isEn ? "Comparison Scope" : "对比人群范围"}
              size="md"
              value={scope}
              onChange={(val) => onScopeChange(val === "friends" ? "friends" : "global")}
            >
              <SegmentedControlItem
                value="global"
                label={isEn ? "Global" : "全域"}
                icon={<Icon icon={Globe} size="sm" />}
              />
              <SegmentedControlItem
                value="friends"
                label={isEn ? "Friends" : "好友圈"}
                icon={<Icon icon={Users} size="sm" />}
              />
            </SegmentedControl>
          )}
        </HStack>

        {error && (
          <Banner
            status="warning"
            title={isEn ? "Neighborhood unavailable" : "邻域数据暂不可用"}
            description={error}
          />
        )}

        {loading && !data && (
          <HStack gap={2} align="center" justify="center" padding={6}>
            <Spinner />
            <Text type="supporting" color="secondary">
              {isEn ? "Computing percentiles and 4D KNN cluster..." : "正在计算百分位与 4D KNN 邻域..."}
            </Text>
          </HStack>
        )}

        {data && (
          <VStack gap={4} width="100%">
            <Grid columns={{ minWidth: 165, max: 4 }} gap={3} width="100%">
              {PERCENTILE_CARD_SPECS.map((spec) => {
                const rank = data.percentiles[spec.key];
                const barVariant = rank.insufficient_sample
                  ? "neutral"
                  : rank.percentile >= 80
                  ? "success"
                  : rank.percentile >= 50
                  ? "accent"
                  : "warning";

                return (
                  <Card key={spec.key} padding={3} variant="muted">
                    <VStack gap={2}>
                      <HStack justify="between" align="center" gap={2}>
                        <Text type="label" weight="semibold" maxLines={1}>
                          {isEn ? spec.titleEn : spec.titleZh}
                        </Text>
                        <Text type="code" hasTabularNumbers>
                          {spec.formatValue(rank.value)}
                        </Text>
                      </HStack>

                      <ProgressBar
                        label={isEn ? spec.titleEn : spec.titleZh}
                        isLabelHidden
                        value={rank.insufficient_sample ? 0 : rank.percentile}
                        max={100}
                        variant={barVariant}
                      />

                      <Text type="supporting" size="xsm" hasTabularNumbers>
                        {formatStandingText(rank)}
                      </Text>
                    </VStack>
                  </Card>
                );
              })}
            </Grid>

            {data.neighbors.length > 0 ? (
              <List
                density="balanced"
                hasDividers
                header={
                  <Text type="label" weight="semibold">
                    {isEn
                      ? `Closest Cognitive Peers (${data.neighbors.length}/${data.k})`
                      : `4D 流形最近认知同伴 (${data.neighbors.length}/${data.k})`}
                  </Text>
                }
              >
                {data.neighbors.map((peer) => {
                  const octConf = octantConfigs[peer.quadrant_code || "Q1-CAL"];
                  const sim = peer.similarity ?? 0;
                  const dist = (peer.peer_distance ?? 0).toFixed(3);
                  return (
                    <ListItem
                      key={peer.id}
                      itemKey={peer.id}
                      onClick={() => onOpenReport(peer.id)}
                      startContent={
                        <Avatar
                          size="sm"
                          src={peer.avatar_url || undefined}
                          name={peer.nickname || peer.name}
                        />
                      }
                      label={peer.nickname || peer.name}
                      description={`${octConf?.name || peer.quadrant_code} · D* ${(
                        peer.metrics?.d_star ?? peer.d_star ?? 0.5
                      ).toFixed(2)} · M ${(peer.metrics?.m_ratio ?? peer.m_ratio ?? 0.9).toFixed(2)}`}
                      endContent={
                        <Text type="code" size="xsm" hasTabularNumbers>
                          {`${sim}% · Δ${dist}`}
                        </Text>
                      }
                    />
                  );
                })}
              </List>
            ) : (
              <Banner
                status="info"
                title={isEn ? "No peers in this scope yet" : "当前对比范围内暂无其他同伴"}
                description={
                  isEn
                    ? "Switch back to Global scope or invite friends to build your local neighborhood."
                    : "可切回全域视野或邀请好友完成评测以构建本地认知微簇。"
                }
              />
            )}
          </VStack>
        )}
      </VStack>
    </Section>
  );
};
