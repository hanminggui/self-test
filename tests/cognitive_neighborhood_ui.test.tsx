import React from "react";
import { describe, test, expect, afterEach } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeProvider } from "../src/frontend/contexts/ThemeContext";
import { AstryxThemeBridge } from "../src/frontend/components/common/AstryxThemeBridge";
import { LocaleProvider } from "../src/frontend/contexts/LocaleContext";
import { computeFocusedViewBox } from "../src/frontend/utils/manifoldUtils";
import CosmicGalaxyCompass from "../src/frontend/CosmicGalaxyCompass";
import CognitiveDome from "../src/frontend/CognitiveDome";
import { CognitiveNeighborhoodPanel } from "../src/frontend/components/analytics/CognitiveNeighborhoodPanel";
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
        <LocaleProvider>{node}</LocaleProvider>
      </AstryxThemeBridge>
    </ThemeProvider>
  );
}

describe("Cognitive Neighborhood UI & 3D Camera Focus", () => {
  const origWindow = (globalThis as any).window;
  const origLs = (globalThis as any).localStorage;

  afterEach(() => {
    (globalThis as any).window = origWindow;
    (globalThis as any).localStorage = origLs;
  });

  test("computeFocusedViewBox zooms around clustered points while preserving 880:560 aspect ratio and canvas bounds", () => {
    const vb = computeFocusedViewBox(
      [
        { x: 430, y: 270, isTarget: true },
        { x: 455, y: 295 },
        { x: 410, y: 260 },
      ],
      880,
      560
    );
    const parts = vb.split(" ").map(Number);
    expect(parts.length).toBe(4);
    const [vx, vy, vw, vh] = parts;
    expect(vx).toBeGreaterThan(0);
    expect(vy).toBeGreaterThan(0);
    expect(vw).toBeLessThan(880);
    expect(vh).toBeLessThan(560);
    expect(vx + vw).toBeLessThanOrEqual(880.1);
    expect(vy + vh).toBeLessThanOrEqual(560.1);
  });

  test("CosmicGalaxyCompass and CognitiveDome render neighborhood links, peer distance badges, and focused viewBox", () => {
    const target = makeSubject("target-1", "Explorer Target", {
      is_current: true,
      is_self: true,
      peer_distance: 0,
      similarity: 100,
    });
    const peer1 = makeSubject("peer-1", "Vega Neighbor", {
      d_star: 0.76,
      m_ratio: 0.94,
      calibration_bias: 0.04,
      peer_distance: 0.025,
      similarity: 97,
    });
    const peer2 = makeSubject("peer-2", "Lyra Neighbor", {
      d_star: 0.72,
      m_ratio: 0.88,
      calibration_bias: 0.01,
      peer_distance: 0.045,
      similarity: 95,
    });

    const octantStatsMap: any = {
      "Q1-CAL": { count: 3, percentage: "100%", avgDStar: "0.75", avgMRatio: "0.91", avgScore: 120 },
    };

    const compassHtml = renderWithProviders(
      <CosmicGalaxyCompass
        subjects={[target, peer1, peer2]}
        onOpenReport={() => {}}
        octantStatsMap={octantStatsMap}
        focusSessionId="target-1"
        isNeighborhoodFocus={true}
      />
    );
    expect(compassHtml).toContain('data-testid="neighborhood-links"');
    expect(compassHtml).toContain('data-testid="peer-distance-badge"');
    expect(compassHtml).toContain("97% Δ0.03");
    expect(compassHtml).not.toContain('viewBox="0 0 880 560"');

    const domeHtml = renderWithProviders(
      <CognitiveDome
        subjects={[target, peer1, peer2]}
        onOpenReport={() => {}}
        octantStatsMap={octantStatsMap}
        focusSessionId="target-1"
        isNeighborhoodFocus={true}
      />
    );
    expect(domeHtml).toContain('data-testid="neighborhood-links"');
    expect(domeHtml).toContain('data-testid="peer-distance-badge"');
    expect(domeHtml).toContain("97% Δ0.03");
    expect(domeHtml).not.toContain('viewBox="0 0 880 560"');
  });

  test("CognitiveNeighborhoodPanel renders 4 percentile badges, view switcher, and KNN peer rows with distances", () => {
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
    expect(html).toContain('data-testid="neighborhood-links"');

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
});
