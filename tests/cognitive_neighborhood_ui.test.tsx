import React from "react";
import { describe, test, expect, afterEach } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeProvider } from "../src/frontend/contexts/ThemeContext";
import { AstryxThemeBridge } from "../src/frontend/components/common/AstryxThemeBridge";
import { LocaleProvider } from "../src/frontend/contexts/LocaleContext";
import { UserProvider } from "../src/frontend/contexts/UserContext";
import { CognitiveNeighborhoodPanel } from "../src/frontend/components/analytics/CognitiveNeighborhoodPanel";
import { LeaderboardPage } from "../src/frontend/pages/LeaderboardPage";
import { LeaderboardPodium } from "../src/frontend/components/leaderboard/LeaderboardPodium";
import { LeaderboardTable } from "../src/frontend/components/leaderboard/LeaderboardTable";
import type { LeaderboardEntry } from "../src/backend/leaderboard";
import type { CognitiveNeighborhoodResponse } from "../src/backend/models";
import type { SubjectPoint } from "../src/frontend/types/admin";

function makeSubject(id: string, name: string, overrides: Partial<SubjectPoint> = {}): SubjectPoint {
  return {
    id,
    name,
    subject_type: "HUMAN",
    final_score: 120,
    quadrant_code: "Q1-CAL",
    first_order_accuracy: 0.85,
    second_order_accuracy: 0.82,
    d_prime: 1.9,
    meta_d_prime: 1.75,
    m_ratio: 0.92,
    calibration_bias: 0.03,
    d_star: 0.78,
    ive: 0.72,
    cognitive_manifold_vector: [0.78, 0.92, 0.03, 0.72],
    metrics: {
      first_order_accuracy: 0.85,
      second_order_accuracy: 0.82,
      reversals_count: 4,
      d_star: 0.78,
      d_prime: 1.9,
      meta_d_prime: 1.75,
      m_ratio: 0.92,
      calibration_bias: 0.03,
      brier_score: 0.11,
      ive: 0.72,
      coachability_index: 68,
      risk_attitude: "MODERATE_RATIONAL" as any,
    },
    ...overrides,
  };
}

function renderWithProviders(
  node: React.ReactElement,
  themeMode: "light" | "dark" = "dark"
): string {
  const store: Record<string, string> = { mind_star_map_locale: "en-US", mind_star_map_theme: themeMode };
  (globalThis as any).localStorage = {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => {
      store[k] = v;
    },
  };
  (globalThis as any).window = {
    localStorage: (globalThis as any).localStorage,
    matchMedia: () => ({ matches: false }),
  };

  return renderToStaticMarkup(
    <ThemeProvider>
      <AstryxThemeBridge>
        <LocaleProvider>
          <UserProvider>{node}</UserProvider>
        </LocaleProvider>
      </AstryxThemeBridge>
    </ThemeProvider>
  );
}

describe("Cognitive Neighborhood Static Panel", () => {
  const origWindow = (globalThis as any).window;
  const origLs = (globalThis as any).localStorage;

  afterEach(() => {
    (globalThis as any).window = origWindow;
    (globalThis as any).localStorage = origLs;
  });

  test("CognitiveNeighborhoodPanel renders static percentile cards and KNN peer list without heavy 3D star-map SVGs", () => {
    const target = makeSubject("target-1", "Explorer Target", { is_current: true, is_self: true });
    const neighbor = makeSubject("peer-1", "Orion Peer", {
      peer_distance: 0.038,
      similarity: 96,
      similarity_percentage: 96,
    });

    const data: CognitiveNeighborhoodResponse = {
      session_id: "target-1",
      scope: "global",
      k: 15,
      population_size: 42,
      target: target as any,
      percentiles: {
        accuracy: { metric: "accuracy", value: 0.85, percentile: 88.1, top_percent: 11.9, sample_size: 42, insufficient_sample: false },
        d_prime: { metric: "d_prime", value: 1.9, percentile: 91.5, top_percent: 8.5, sample_size: 42, insufficient_sample: false },
        m_ratio: { metric: "m_ratio", value: 0.92, percentile: 96.2, top_percent: 3.8, sample_size: 42, insufficient_sample: false },
        calibration_bias: { metric: "calibration_bias", value: 0.03, percentile: 84.0, top_percent: 16.0, sample_size: 42, insufficient_sample: false },
      },
      neighbors: [neighbor as any],
    };

    const html = renderWithProviders(
      <CognitiveNeighborhoodPanel
        data={data}
        loading={false}
        scope="global"
        onScopeChange={() => {}}
        onOpenReport={() => {}}
      />
    );

    expect(html).toContain("96.2%");
    expect(html).toContain("Top 3.8%");
    expect(html).toContain("88.1%");
    expect(html).toContain("91.5%");
    expect(html).toContain("84.0%");
    expect(html).toContain("Orion Peer");
    expect(html).toContain("96%");
    expect(html).toContain("0.038");
    // Must not mount heavy 3D star-map compass or dome
    expect(html).not.toContain('viewBox="0 0 880 560"');
    expect(html).not.toContain("Cosmic Compass");
    expect(html).not.toContain("3D Dome");

    // Insufficient sample size must show 0 progress rather than 100% full bar
    const sparseHtml = renderWithProviders(
      <CognitiveNeighborhoodPanel
        data={{
          ...data,
          population_size: 1,
          percentiles: {
            accuracy: { metric: "accuracy", value: 0.85, percentile: 100, top_percent: 0, sample_size: 1, insufficient_sample: true },
            d_prime: { metric: "d_prime", value: 1.9, percentile: 100, top_percent: 0, sample_size: 1, insufficient_sample: true },
            m_ratio: { metric: "m_ratio", value: 0.92, percentile: 100, top_percent: 0, sample_size: 1, insufficient_sample: true },
            calibration_bias: { metric: "calibration_bias", value: 0.03, percentile: 100, top_percent: 0, sample_size: 1, insufficient_sample: true },
          },
          neighbors: [],
        }}
        loading={false}
        scope="global"
        onScopeChange={() => {}}
        onOpenReport={() => {}}
      />
    );
    expect(sparseHtml).toContain("Insufficient peer sample");
    expect(sparseHtml).toContain('aria-valuenow="0"');
    expect(sparseHtml).not.toContain('aria-valuenow="100"');
  });

  test("LeaderboardPage renders standalone leaderboard cohorts, dimensions, and dual-theme navigation without embedding 3D canvases", () => {
    const darkHtml = renderWithProviders(<LeaderboardPage initialSessionId={null} />, "dark");
    expect(darkHtml).toContain("Cognitive Leaderboard");
    expect(darkHtml).toContain("TOPSIS");
    expect(darkHtml).toContain("Overall");
    expect(darkHtml).toContain("Humans");
    expect(darkHtml).toContain("AI Agents");
    expect(darkHtml).toContain('role="radiogroup"');
    expect(darkHtml).not.toContain('viewBox="0 0 880 560"');

    const lightHtml = renderWithProviders(
      <LeaderboardPage inAppLayout={true} initialSessionId={null} />,
      "light"
    );
    expect(lightHtml).toContain("Cognitive Leaderboard");
    expect(lightHtml).toContain("data-cohort=\"all\"");
    expect(lightHtml).toContain("data-cohort=\"human\"");
    expect(lightHtml).toContain("data-cohort=\"agent\"");
    expect(lightHtml).not.toContain('viewBox="0 0 880 560"');
  });

  test("LeaderboardTable & LeaderboardPodium render true topsis_score on sub-dimension tabs and valid aria-sort / tablist semantics", () => {
    const entries: LeaderboardEntry[] = [
      {
        rank: 1,
        id: "agent-1",
        name: "Claude 3.7 Sonnet",
        subject_type: "LLM_AGENT",
        cohort: "agent",
        role_title: "The Grand Archmage",
        quadrant_code: "Q1-CAL",
        model_name: "claude-3-7-sonnet",
        score: 0.91,
        topsis_score: 92.34,
        metrics: {
          d_star: 0.91,
          m_ratio: 1.24,
          calibration_accuracy: 0.96,
          brier_score: 0.04,
          calibration_bias: 0.02,
          ive: 0.62,
          formal_score: 196,
          composite_cognitive_score: 178.36,
          ccs: 178.36,
          eir: 22.47,
          total_tokens: 14200,
        },
      },
      {
        rank: 2,
        id: "human-1",
        name: "Alex",
        subject_type: "HUMAN",
        cohort: "human",
        role_title: "The Mystic Alchemist",
        quadrant_code: "Q2-EVO",
        score: 0.78,
        topsis_score: 81.45,
        metrics: {
          d_star: 0.78,
          m_ratio: 1.07,
          calibration_accuracy: 0.9,
          brier_score: 0.1,
          calibration_bias: -0.04,
          ive: 0.75,
          formal_score: 150,
          composite_cognitive_score: 117,
          ccs: 117,
          eir: 18.75,
          total_duration_ms: 120000,
        },
      },
    ];

    const tableHtml = renderWithProviders(
      <LeaderboardTable
        entries={entries}
        allCohortEntries={entries}
        cohort="all"
        onCohortChange={() => {}}
        activeTab="reasoning"
        onTabChange={() => {}}
        targetSessionId="human-1"
        searchQuery=""
        onSearchQueryChange={() => {}}
        archetypeFilter="ALL"
        onArchetypeFilterChange={() => {}}
        onOpenReport={() => {}}
        onStartDuel={() => {}}
        onStartAssessment={() => {}}
      />,
      "light"
    );

    // Secondary TOPSIS column must display true topsis_score (92.34 / 81.45), never d_star
    expect(tableHtml).toContain("92.34");
    expect(tableHtml).toContain("81.45");
    // Accessible tablist and exactly one aria-sort header (never aria-sort="none")
    expect(tableHtml).toContain('role="tablist"');
    expect(tableHtml).toContain('aria-selected="true"');
    expect((tableHtml.match(/aria-sort=/g) || []).length).toBe(1);
    expect(tableHtml).not.toContain('aria-sort="none"');

    const podiumHtml = renderWithProviders(
      <LeaderboardPodium
        entries={entries}
        activeTab="reasoning"
        targetSessionId="human-1"
        onOpenReport={() => {}}
        onStartDuel={() => {}}
      />,
      "dark"
    );
    expect(podiumHtml).toContain("Claude 3.7 Sonnet");
    expect(podiumHtml).toContain("Alex");
    expect(podiumHtml).toContain("0.91");
  });
});
