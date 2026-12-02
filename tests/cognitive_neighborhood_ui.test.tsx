import React from "react";
import { describe, test, expect, afterEach } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeProvider } from "../src/frontend/contexts/ThemeContext";
import { AstryxThemeBridge } from "../src/frontend/components/common/AstryxThemeBridge";
import { LocaleProvider } from "../src/frontend/contexts/LocaleContext";
import { UserProvider } from "../src/frontend/contexts/UserContext";
import { CognitiveNeighborhoodPanel } from "../src/frontend/components/analytics/CognitiveNeighborhoodPanel";
import { LeaderboardPage } from "../src/frontend/pages/LeaderboardPage";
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

function renderWithProviders(node: React.ReactElement): string {
  const store: Record<string, string> = { mind_star_map_locale: "en-US", mind_star_map_theme: "dark" };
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

  test("LeaderboardPage renders standalone leaderboard dimensions and navigation without embedding 3D canvases", () => {
    const html = renderWithProviders(<LeaderboardPage initialSessionId={null} />);
    expect(html).toContain("Cognitive Leaderboard");
    expect(html).toContain("TOPSIS");
    expect(html).toContain("Global Multi-Dimensional Leaderboard");
    expect(html).not.toContain('viewBox="0 0 880 560"');
  });
});
