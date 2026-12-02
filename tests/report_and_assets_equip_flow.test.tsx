import { describe, expect, it, beforeEach, afterEach } from "bun:test";
import React from "react";
import { renderToString } from "react-dom/server";
import { setGlobalLocale, t } from "../src/i18n";
import { IdentityShowcaseCard } from "../src/frontend/components/avatar/IdentityShowcaseCard";
import {
  AssetsPage,
  ArchetypeDetailContent,
  findRepresentativeIdentity,
} from "../src/frontend/pages/AssetsPage";
import {
  downloadSvgAsPng,
  downloadSvgSource,
} from "../src/frontend/components/avatar/avatarExport";
import { CompositeArchetypeAvatar } from "../src/frontend/components/avatar/CompositeArchetypeAvatar";

describe("03: Read-Only Report & /assets Showcase, Locked Silhouettes, Dual-Theme Export & i18n", () => {
  beforeEach(() => {
    setGlobalLocale("zh-CN");
  });

  afterEach(() => {
    setGlobalLocale("zh-CN");
  });

  describe("1. Read-Only Report Showcase & Export (Zero Equip Controls)", () => {
    it("IdentityShowcaseCard renders read-only 4-view showcase & export controls without equip toggles", () => {
      const dictZh = t("zh-CN").identityShowcase;
      const html = renderToString(
        React.createElement(IdentityShowcaseCard, {
          quadrantCode: "Q1-CAL",
          metrics: { d_prime: 2.1, m_ratio: 1.0, calibration_bias: 0.05, first_order_accuracy: 0.85 },
          subjectName: "Explorer",
          praiseTagline: "Pure Clarity",
        })
      );
      expect(html).not.toContain('data-testid="identity-equip-toggle"');
      expect(html).toContain(dictZh.tabPortrait);
      expect(html).toContain(dictZh.tabAvatar);
      expect(html).toContain(dictZh.tabMedal);
      expect(html).toContain(dictZh.tabBanner);
      expect(html).toContain('data-testid="identity-export-png"');
      expect(html).toContain('data-testid="identity-export-svg"');
    });
  });

  describe("2. Bilingual i18n Rendering (Zero Hardcoded Chinese in en-US)", () => {
    it("IdentityShowcaseCard renders completely in English when locale is en-US with zero CJK characters", () => {
      setGlobalLocale("en-US");
      const dictEn = t("en-US").identityShowcase;

      const htmlEn = renderToString(
        React.createElement(IdentityShowcaseCard, {
          quadrantCode: "Q4-PIO",
          metrics: { d_prime: 2.3, m_ratio: 1.2, calibration_bias: 0.04, first_order_accuracy: 0.88 },
          subjectName: "Arthur",
          praiseTagline: "Blazing Sun",
        })
      );

      expect(htmlEn).toContain(dictEn.exclusiveBadge);
      expect(htmlEn).toContain(dictEn.tabPortrait);
      expect(htmlEn).toContain(dictEn.tabAvatar);
      expect(htmlEn).toContain(dictEn.tabMedal);
      expect(htmlEn).toContain(dictEn.tabBanner);
      expect(htmlEn).toContain(dictEn.traitsTitle);
      expect(htmlEn).toContain(dictEn.downloadPngBtn);
      expect(htmlEn).toContain(dictEn.downloadSvgBtn);
      expect(htmlEn).toContain("The Solar Conqueror");
      expect(htmlEn).not.toContain('data-testid="identity-equip-toggle"');
      // Must contain zero CJK characters in en-US mode
      expect(htmlEn).not.toMatch(/[\u4e00-\u9fff]/);
    });

    it("AssetsPage guest view and read-only detail drawer render completely in English in en-US mode with zero CJK leaks", () => {
      setGlobalLocale("en-US");
      const assetsDictEn = t("en-US").assets;

      const gridHtmlEn = renderToString(React.createElement(AssetsPage));
      expect(gridHtmlEn).toContain(assetsDictEn.tabAll);
      expect(gridHtmlEn).toContain(assetsDictEn.tabUnlocked);
      expect(gridHtmlEn).toContain(assetsDictEn.tabLocked);
      expect(gridHtmlEn).not.toMatch(/[\u4e00-\u9fff]/);

      const unlockedAsset = {
        quadrant_code: "Q2-EVO",
        archetype: "ADAPTIVE_LEARNER",
        role_title: "The Mystic Alchemist",
        english_title: "The Adaptive Learner",
        praise_tagline: "Transmuting Lead into Wisdom",
        strength_tags: ["Epistemic Calibration", "Rapid Evolution"],
        empowering_feedback: "You refine intuition dynamically.",
        skills: [
          { icon: "⚗️", type: "Passive", name: "Insight Catalyst", desc: "Turns error into signal." },
          { icon: "✨", type: "Core", name: "Phase Adaptation", desc: "Adjusts confidence bounds." },
        ],
        unlocked: true,
        count: 2,
        best_d_prime: 1.9,
        best_m_ratio: 1.05,
        latest_session_id: "sess_q2_rep",
        latest_unlocked_at: "2026-11-28T00:00:00.000Z",
      };

      const drawerHtmlEn = renderToString(
        React.createElement(ArchetypeDetailContent, {
          asset: unlockedAsset,
          representativeIdentity: {
            session_id: "sess_q2_rep",
            quadrant_code: "Q2-EVO",
            traits: { acuity_tier: 2, metacog_tier: 2, calibration_tier: 3, accuracy_tier: 2 },
            unlocked_at: "2026-11-28T00:00:00.000Z",
          },
        })
      );

      expect(drawerHtmlEn).not.toContain('data-testid="assets-drawer-equip-toggle"');
      expect(drawerHtmlEn).toContain(assetsDictEn.archetypeStatusLabel);
      expect(drawerHtmlEn).toContain(assetsDictEn.levelAdept);
      expect(drawerHtmlEn).not.toMatch(/[\u4e00-\u9fff]/);
    });
  });

  describe("3. /assets Grid Silhouettes & Read-Only Detail Drawer", () => {
    it("AssetsPage renders locked archetypes with data-locked=true dashed silhouettes", () => {
      setGlobalLocale("zh-CN");
      const html = renderToString(React.createElement(AssetsPage));
      // Unauthenticated default renders all 8 archetypes as locked silhouettes
      const lockedMatches = html.match(/data-locked="true"/g) || [];
      expect(lockedMatches.length).toBe(8);
      expect(html).toContain("stroke-dasharray");
    });

    it("ArchetypeDetailContent renders unlocked portrait with traits and locked silhouette without equip toggles", () => {
      setGlobalLocale("zh-CN");

      const unlockedAsset = {
        quadrant_code: "Q1-CAL",
        archetype: "SOVEREIGN",
        role_title: "人形外挂",
        english_title: "The Sovereign",
        praise_tagline: "你开了 · 诗人握持",
        strength_tags: ["高维逻辑"],
        empowering_feedback: "稳健自洽",
        skills: [{ icon: "⚡", type: "核心特技", name: "算力透视", desc: "穿透迷雾" }],
        unlocked: true,
        count: 3,
        best_d_prime: 2.4,
        best_m_ratio: 1.3,
        latest_session_id: "sess_q1_rep",
        latest_unlocked_at: "2026-11-28T00:00:00.000Z",
      };

      const unlockedDrawerHtml = renderToString(
        React.createElement(ArchetypeDetailContent, {
          asset: unlockedAsset,
          representativeIdentity: {
            session_id: "sess_q1_rep",
            quadrant_code: "Q1-CAL",
            traits: { acuity_tier: 3, metacog_tier: 3, calibration_tier: 3, accuracy_tier: 3 },
            unlocked_at: "2026-11-28T00:00:00.000Z",
          },
        })
      );

      expect(unlockedDrawerHtml).toContain('data-locked="false"');
      expect(unlockedDrawerHtml).toContain('data-tier-acuity="3"');
      expect(unlockedDrawerHtml).toContain('data-tier-metacog="3"');
      expect(unlockedDrawerHtml).not.toContain('data-testid="assets-drawer-equip-toggle"');

      const lockedDrawerHtml = renderToString(
        React.createElement(ArchetypeDetailContent, {
          asset: {
            ...unlockedAsset,
            unlocked: false,
            count: 0,
            latest_session_id: null,
          },
          representativeIdentity: null,
        })
      );

      expect(lockedDrawerHtml).toContain('data-locked="true"');
      expect(lockedDrawerHtml).not.toContain('data-testid="assets-drawer-equip-toggle"');
    });

    it("findRepresentativeIdentity prefers latest_session_id and falls back to quadrant_code only when unlocked", () => {
      const baseAsset = {
        quadrant_code: "Q1-CAL",
        archetype: "SOVEREIGN",
        role_title: "The Sovereign",
        english_title: "The Sovereign",
        praise_tagline: "Tag",
        strength_tags: [],
        empowering_feedback: "Feedback",
        skills: [],
        unlocked: true,
        count: 2,
        best_d_prime: 2.0,
        best_m_ratio: 1.1,
        latest_session_id: "s_latest",
        latest_unlocked_at: null,
      };
      const identities = [
        {
          session_id: "s_older",
          quadrant_code: "Q1-CAL",
          traits: { acuity_tier: 1, metacog_tier: 1, calibration_tier: 1, accuracy_tier: 1 },
          unlocked_at: "2026-11-27T00:00:00.000Z",
        },
        {
          session_id: "s_latest",
          quadrant_code: "Q1-CAL",
          traits: { acuity_tier: 3, metacog_tier: 3, calibration_tier: 3, accuracy_tier: 3 },
          unlocked_at: "2026-11-28T00:00:00.000Z",
        },
      ] as const;

      expect(findRepresentativeIdentity(baseAsset, [...identities])?.session_id).toBe("s_latest");
      expect(
        findRepresentativeIdentity({ ...baseAsset, latest_session_id: "missing" }, [...identities])?.session_id
      ).toBe("s_older");
      expect(findRepresentativeIdentity({ ...baseAsset, unlocked: false }, [...identities])).toBeNull();
    });
  });

  describe("4. Dual-Theme PNG & SVG Export for Showcase Card", () => {
    it("exports valid theme-baked SVG and PNG in both Light (Playful Dopamine) and Dark (Acid Cyber) themes", async () => {
      const prevDoc = (globalThis as any).document;
      const prevSerializer = (globalThis as any).XMLSerializer;
      const prevURL = (globalThis as any).URL;
      const prevImage = (globalThis as any).Image;

      for (const mode of ["light", "dark"] as const) {
        const rawSvg = renderToString(
          React.createElement(CompositeArchetypeAvatar, {
            quadrantCode: "Q1-CAL",
            variant: "portrait",
            theme: "auto",
            traits: { acuity_tier: 3, metacog_tier: 2, calibration_tier: 3, accuracy_tier: 2 },
          })
        );

        const downloadedFiles: Array<{ filename: string; content?: string }> = [];
        const capturedBlobs: Blob[] = [];

        const mockSvgEl = {
          classList: { contains: (c: string) => c === "theme-auto" },
          getAttribute: (k: string) => {
            if (k === "data-archetype") return "Q1-CAL";
            if (k === "viewBox") return "0 0 800 1000";
            return null;
          },
          setAttribute: () => {},
          cloneNode: () => mockSvgEl,
        } as unknown as SVGSVGElement;

        (globalThis as any).XMLSerializer = class {
          serializeToString() {
            return rawSvg;
          }
        };
        (globalThis as any).URL = {
          createObjectURL: (blob: Blob) => {
            capturedBlobs.push(blob);
            return "blob:mock";
          },
          revokeObjectURL: () => {},
        };
        (globalThis as any).Image = class {
          crossOrigin = "";
          onload: (() => void) | null = null;
          onerror: ((e: unknown) => void) | null = null;
          set src(_val: string) {
            setTimeout(() => this.onload?.(), 0);
          }
        };
        (globalThis as any).document = {
          documentElement: {
            classList: { contains: (cls: string) => (mode === "dark" ? cls === "dark" : false) },
            getAttribute: () => mode,
          },
          body: {
            appendChild: () => {},
            removeChild: () => {},
          },
          createElement: (tag: string) => {
            if (tag === "a") {
              const anchor = {
                href: "",
                download: "",
                click: () => {
                  downloadedFiles.push({ filename: anchor.download });
                },
              };
              return anchor;
            }
            if (tag === "canvas") {
              return {
                width: 0,
                height: 0,
                getContext: () => ({
                  imageSmoothingEnabled: false,
                  imageSmoothingQuality: "low",
                  drawImage: () => {},
                }),
                toDataURL: () => "data:image/png;base64,MOCK",
              };
            }
            return {};
          },
        };

        try {
          const svgOk = downloadSvgSource(mockSvgEl, `q1-cal-portrait-${mode}.svg`);
          expect(svgOk).toBe(true);
          const svgText = await capturedBlobs[0].text();
          expect(svgText).toContain(`data-exported-theme="${mode}"`);
          expect(svgText).toContain(mode === "dark" ? "#08080C" : "#FFFDF8");
          expect(svgText).not.toContain("var(--");

          const pngOk = await downloadSvgAsPng(mockSvgEl, `q1-cal-portrait-${mode}.png`, 1024);
          expect(pngOk).toBe(true);
          expect(downloadedFiles.map((d) => d.filename)).toEqual([
            `q1-cal-portrait-${mode}.svg`,
            `q1-cal-portrait-${mode}.png`,
          ]);
        } finally {
          (globalThis as any).document = prevDoc;
          (globalThis as any).XMLSerializer = prevSerializer;
          (globalThis as any).URL = prevURL;
          (globalThis as any).Image = prevImage;
        }
      }
    });
  });
});
