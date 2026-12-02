import { describe, expect, test } from "bun:test";
import React from "react";
import { renderToString } from "react-dom/server";
import {
  parseAvatarTraits,
  sanitizeTraits,
  normalizeQuadrantCode,
  getAvatarThemeTokens,
  ARCHETYPE_METADATA,
  CANONICAL_QUADRANTS,
  VARIANT_VIEWBOX,
  type AvatarVariant,
} from "../src/frontend/components/avatar/avatarTraits";
import { CompositeArchetypeAvatar } from "../src/frontend/components/avatar/CompositeArchetypeAvatar";
import {
  bakeThemeIntoSvgString,
  detectActiveAvatarTheme,
  serializeStandaloneSvg,
  downloadSvgSource,
  downloadSvgAsPng,
} from "../src/frontend/components/avatar/avatarExport";

describe("Composite Archetype Avatar & Traits Assembly Suite", () => {
  test("normalizeQuadrantCode handles all 8 canonical codes and aliases correctly", () => {
    for (const code of CANONICAL_QUADRANTS) {
      expect(normalizeQuadrantCode(code)).toBe(code);
    }

    expect(normalizeQuadrantCode("SOVEREIGN")).toBe("Q1-CAL");
    expect(normalizeQuadrantCode("adaptive_learner")).toBe("Q2-EVO");
    expect(normalizeQuadrantCode("Q3-SEN")).toBe("Q3-SEN");
    expect(normalizeQuadrantCode("AUDACIOUS_PIONEER")).toBe("Q4-PIO");
    expect(normalizeQuadrantCode("ANXIOUS_RETREATER")).toBe("Q5-RET");
    expect(normalizeQuadrantCode("BLIND_GAMBLER")).toBe("Q6-GAM");
    expect(normalizeQuadrantCode("PRAGMATIC_ARBITRAGEUR")).toBe("Q7-ARB");
    expect(normalizeQuadrantCode("STOCHASTIC_DRIFTER")).toBe("Q8-DRI");

    // Invalid and undefined fallbacks
    expect(normalizeQuadrantCode(null)).toBe("Q1-CAL");
    expect(normalizeQuadrantCode("UNKNOWN_FOOBAR")).toBe("Q1-CAL");
  });

  test("parseAvatarTraits calculates tiers accurately across boundaries and handles NaN/negative/out-of-bounds safely", () => {
    // Normal high-performing profile
    const high = parseAvatarTraits({
      d_prime: 2.45,
      m_ratio: 1.25,
      calibration_bias: 0.04,
      first_order_accuracy: 0.88,
    });
    expect(high.acuity_tier).toBe(3);
    expect(high.metacog_tier).toBe(3);
    expect(high.calibration_tier).toBe(3);
    expect(high.accuracy_tier).toBe(3);

    // Foundation beginner profile
    const foundation = parseAvatarTraits({
      d_prime: 0.8,
      m_ratio: 0.5,
      calibration_bias: 0.45,
      first_order_accuracy: 0.55,
    });
    expect(foundation.acuity_tier).toBe(1);
    expect(foundation.metacog_tier).toBe(1);
    expect(foundation.calibration_tier).toBe(1);
    expect(foundation.accuracy_tier).toBe(1);

    // Robust edge cases: NaN, negative, missing objects, out-of-bounds
    const empty = parseAvatarTraits(null);
    expect(empty.acuity_tier).toBe(1);
    expect(empty.metacog_tier).toBe(1);
    expect(empty.calibration_tier).toBe(1);
    expect(empty.accuracy_tier).toBe(1);

    const extremeProfile = parseAvatarTraits({
      d_prime: NaN,
      m_ratio: -5.0,
      calibration_bias: Infinity,
      first_order_accuracy: 1.5,
    });
    expect(extremeProfile.acuity_tier).toBe(1);
    expect(extremeProfile.metacog_tier).toBe(1);
    expect(extremeProfile.calibration_tier).toBe(1);
    expect(extremeProfile.accuracy_tier).toBe(1);

    const overflowProfile = parseAvatarTraits({
      d_prime: Infinity,
      m_ratio: 999,
      calibration_bias: -5.0,
      first_order_accuracy: -0.25,
    });
    expect(overflowProfile).toEqual({
      acuity_tier: 1,
      metacog_tier: 1,
      calibration_tier: 1,
      accuracy_tier: 1,
    });
  });

  test("sanitizeTraits safely falls back invalid tier values to L1", () => {
    expect(
      sanitizeTraits({
        acuity_tier: 99 as any,
        metacog_tier: -1 as any,
        calibration_tier: NaN as any,
        accuracy_tier: 3,
      })
    ).toEqual({
      acuity_tier: 1,
      metacog_tier: 1,
      calibration_tier: 1,
      accuracy_tier: 3,
    });
  });

  test("ARCHETYPE_METADATA contains no external bitmap image references", () => {
    const serialized = JSON.stringify(ARCHETYPE_METADATA);
    expect(serialized).not.toContain("image_url");
    expect(serialized).not.toContain(".jpg");
    expect(serialized).not.toContain("/archetypes/");
  });

  test("VARIANT_VIEWBOX covers all 4 presentation modes", () => {
    expect(VARIANT_VIEWBOX.avatar).toBeDefined();
    expect(VARIANT_VIEWBOX.medal).toBeDefined();
    expect(VARIANT_VIEWBOX.portrait).toBeDefined();
    expect(VARIANT_VIEWBOX.banner).toBeDefined();
  });

  test("renders pure-vector Cyber-Totem Bust without <image> tags and differentiates all 8 archetypes", () => {
    const bustSignatures = new Set<string>();

    for (const code of CANONICAL_QUADRANTS) {
      const svg = renderToString(
        React.createElement(CompositeArchetypeAvatar, {
          quadrantCode: code,
          metrics: {
            d_prime: 2.3,
            m_ratio: 1.2,
            calibration_bias: 0.05,
            first_order_accuracy: 0.9,
          },
          variant: "portrait",
        })
      );

      expect(svg).toContain("<svg");
      expect(svg).toContain("</svg>");
      expect(svg).not.toContain("<image");
      expect(svg).not.toContain("q1_sovereign");
      expect(svg).toContain(`data-archetype="${code}"`);
      expect(svg).toContain('data-layer="0-accuracy-aura"');
      expect(svg).toContain('data-layer="1-metacog-astrolabe"');
      expect(svg).toContain('data-layer="2-character-illustration"');
      expect(svg).toContain('data-layer="3-calibration-crest"');
      expect(svg).toContain('data-layer="4-acuity-ocular-hud"');
      expect(svg).toContain('data-layer="5-foreground-particles"');

      const bustMatch = svg.match(/data-archetype-bust="[^"]+"[\s\S]*?<\/g>/);
      expect(bustMatch).not.toBeNull();
      bustSignatures.add(bustMatch![0]);
    }

    expect(bustSignatures.size).toBe(8);
  });

  test("renders locked state as low-contrast dashed silhouette per archetype", () => {
    const lockedBusts = new Set<string>();
    for (const code of CANONICAL_QUADRANTS) {
      const svg = renderToString(
        React.createElement(CompositeArchetypeAvatar, {
          quadrantCode: code,
          locked: true,
          variant: "avatar",
        })
      );
      expect(svg).toContain('data-locked="true"');
      expect(svg).toContain("stroke-dasharray");
      expect(svg).not.toContain("<image");
      const bustMatch = svg.match(/data-archetype-bust="[^"]+"[\s\S]*?<\/g>/);
      expect(bustMatch).not.toBeNull();
      lockedBusts.add(bustMatch![0]);
    }
    expect(lockedBusts.size).toBe(8);
  });

  test("renders distinct L1, L2, and L3 trait layers across all 4 variants and safely falls back on extreme or missing metrics", () => {
    const variants: AvatarVariant[] = ["avatar", "medal", "portrait", "banner"];
    for (const variant of variants) {
      const svg = renderToString(
        React.createElement(CompositeArchetypeAvatar, {
          quadrantCode: "INVALID_CODE",
          metrics: {
            d_prime: NaN,
            m_ratio: -10,
            calibration_bias: 99,
            first_order_accuracy: 1.8,
          },
          variant,
        })
      );
      expect(svg).toContain(`viewBox="${VARIANT_VIEWBOX[variant]}"`);
      expect(svg).toContain('data-archetype="Q1-CAL"');
      expect(svg).toContain('data-tier-acuity="1"');
      expect(svg).toContain('data-tier-metacog="1"');
      expect(svg).toContain('data-tier-calibration="1"');
      expect(svg).toContain('data-tier-accuracy="1"');
    }

    // Verify L1 vs L2 vs L3 visual differentiation across layers 0, 1, 3, 4
    const l1Svg = renderToString(
      React.createElement(CompositeArchetypeAvatar, {
        quadrantCode: "Q2-EVO",
        traits: { acuity_tier: 1, metacog_tier: 1, calibration_tier: 1, accuracy_tier: 1 },
        variant: "avatar",
      })
    );
    const l2Svg = renderToString(
      React.createElement(CompositeArchetypeAvatar, {
        quadrantCode: "Q2-EVO",
        traits: { acuity_tier: 2, metacog_tier: 2, calibration_tier: 2, accuracy_tier: 2 },
        variant: "avatar",
      })
    );
    const l3Svg = renderToString(
      React.createElement(CompositeArchetypeAvatar, {
        quadrantCode: "Q2-EVO",
        traits: { acuity_tier: 3, metacog_tier: 3, calibration_tier: 3, accuracy_tier: 3 },
        variant: "avatar",
      })
    );
    expect(l1Svg).not.toBe(l2Svg);
    expect(l2Svg).not.toBe(l3Svg);
    // L1 still renders concrete elements inside Layer 3 & Layer 4
    expect(l1Svg).toMatch(/data-layer="3-calibration-crest"[\s\S]*?<polygon/);
    expect(l1Svg).toMatch(/data-layer="4-acuity-ocular-hud"[\s\S]*?<circle/);

    // Invalid direct traits and invalid variant also fall back cleanly
    const fallbackSvg = renderToString(
      React.createElement(CompositeArchetypeAvatar, {
        quadrantCode: null,
        traits: { acuity_tier: 99 as any, metacog_tier: 0 as any },
        variant: "nonexistent" as any,
      })
    );
    expect(fallbackSvg).toContain(`viewBox="${VARIANT_VIEWBOX.avatar}"`);
    expect(fallbackSvg).toContain('data-tier-acuity="1"');
    expect(fallbackSvg).toContain('data-tier-metacog="1"');
  });

  test("generates unique instance-scoped <defs> IDs across concurrent instances on the same page", () => {
    const html = renderToString(
      React.createElement(
        "div",
        null,
        React.createElement(CompositeArchetypeAvatar, {
          quadrantCode: "Q1-CAL",
          variant: "banner",
        }),
        React.createElement(CompositeArchetypeAvatar, {
          quadrantCode: "Q1-CAL",
          variant: "avatar",
        }),
        React.createElement(CompositeArchetypeAvatar, {
          quadrantCode: "Q7-ARB",
          variant: "portrait",
        })
      )
    );

    const defIds = Array.from(
      html.matchAll(/<(?:clipPath|filter|linearGradient)\b[^>]*\bid="([^"]+)"/g)
    ).map((m) => m[1]);

    expect(defIds.length).toBeGreaterThanOrEqual(9);
    const uniqueIds = new Set(defIds);
    expect(uniqueIds.size).toBe(defIds.length);

    // Every url(#...) reference must point to an existing defined ID
    const urlRefs = Array.from(html.matchAll(/url\(#([^)]+)\)/g)).map((m) => m[1]);
    expect(urlRefs.length).toBeGreaterThan(0);
    for (const ref of urlRefs) {
      expect(uniqueIds.has(ref)).toBe(true);
    }
  });

  test("bakeThemeIntoSvgString bakes Playful Dopamine (light) and Acid Cyber (dark) tokens cleanly without host CSS dependency", () => {
    const rawSvg = renderToString(
      React.createElement(CompositeArchetypeAvatar, {
        quadrantCode: "Q4-PIO",
        metrics: {
          d_prime: 2.4,
          m_ratio: 1.2,
          calibration_bias: 0.03,
          first_order_accuracy: 0.9,
        },
        variant: "portrait",
        theme: "auto",
      })
    );

    const lightSvg = bakeThemeIntoSvgString(rawSvg, { theme: "light" });
    const lightTokens = getAvatarThemeTokens("Q4-PIO", "light");
    expect(lightSvg).toContain('data-exported-theme="light"');
    expect(lightSvg).toContain("theme-light");
    expect(lightSvg).not.toContain("theme-auto");
    expect(lightSvg).not.toContain("html.dark");
    expect(lightSvg).not.toContain("var(--");
    expect(lightSvg).toContain(lightTokens["--ink"]);
    expect(lightSvg).toContain(lightTokens["--paper-bg"]);
    expect(lightSvg).toContain(lightTokens["--arch-pri"]);

    const darkSvg = bakeThemeIntoSvgString(rawSvg, { theme: "dark" });
    const darkTokens = getAvatarThemeTokens("Q4-PIO", "dark");
    expect(darkSvg).toContain('data-exported-theme="dark"');
    expect(darkSvg).toContain("theme-dark");
    expect(darkSvg).not.toContain("theme-auto");
    expect(darkSvg).not.toContain("html.dark");
    expect(darkSvg).not.toContain("var(--");
    expect(darkSvg).toContain(darkTokens["--ink"]);
    expect(darkSvg).toContain(darkTokens["--bust-stroke"]);
    expect(darkSvg).toContain(darkTokens["--paper-bg"]);
    expect(darkSvg).toContain(darkTokens["--pri-gold"]);
    expect(darkSvg).toContain(darkTokens["--arch-pri"]);
  });

  test("detectActiveAvatarTheme and serializeStandaloneSvg respect SVG class override and html.dark host theme", () => {
    const prevDoc = (globalThis as any).document;
    try {
      (globalThis as any).document = {
        documentElement: {
          classList: { contains: (cls: string) => cls === "dark" },
          getAttribute: () => "dark",
        },
      };

      const makeMockSvg = (classes: string[], quad: string, viewBox: string) => {
        const attrs: Record<string, string> = {
          "data-archetype": quad,
          viewBox,
          class: classes.join(" "),
        };
        return {
          classList: { contains: (c: string) => classes.includes(c) },
          getAttribute: (k: string) => attrs[k] ?? null,
          setAttribute: (k: string, v: string) => {
            attrs[k] = v;
          },
          cloneNode: () => makeMockSvg([...classes], quad, viewBox),
        } as unknown as SVGSVGElement;
      };

      const autoSvgEl = makeMockSvg(["composite-avatar-engine", "theme-auto"], "Q1-CAL", VARIANT_VIEWBOX.avatar);
      expect(detectActiveAvatarTheme(autoSvgEl)).toBe("dark");

      const explicitLightSvgEl = makeMockSvg(["composite-avatar-engine", "theme-light"], "Q1-CAL", VARIANT_VIEWBOX.avatar);
      expect(detectActiveAvatarTheme(explicitLightSvgEl)).toBe("light");

      const rawDark = renderToString(
        React.createElement(CompositeArchetypeAvatar, {
          quadrantCode: "Q2-EVO",
          variant: "avatar",
          theme: "auto",
        })
      );
      const prevSerializer = (globalThis as any).XMLSerializer;
      (globalThis as any).XMLSerializer = class {
        serializeToString() {
          return rawDark;
        }
      };

      try {
        const exported = serializeStandaloneSvg(autoSvgEl);
        expect(exported).toContain('data-exported-theme="dark"');
        expect(exported).toContain("#08080C");
        expect(exported).not.toContain("var(--");
      } finally {
        (globalThis as any).XMLSerializer = prevSerializer;
      }
    } finally {
      (globalThis as any).document = prevDoc;
    }
  });

  test("downloadSvgSource and downloadSvgAsPng export theme-baked files with aspect-correct PNG dimensions", async () => {
    const prevDoc = (globalThis as any).document;
    const prevSerializer = (globalThis as any).XMLSerializer;
    const prevURL = (globalThis as any).URL;
    const prevImage = (globalThis as any).Image;

    const rawBanner = renderToString(
      React.createElement(CompositeArchetypeAvatar, {
        quadrantCode: "Q3-SEN",
        variant: "banner",
        theme: "auto",
      })
    );

    const capturedBlobs: Blob[] = [];
    const clicks: Array<{ href: string; download: string }> = [];
    let canvasWidth = 0;
    let canvasHeight = 0;
    let drewImage = false;

    const bannerSvgEl = {
      classList: { contains: (c: string) => c === "theme-auto" },
      getAttribute: (k: string) => {
        if (k === "data-archetype") return "Q3-SEN";
        if (k === "viewBox") return VARIANT_VIEWBOX.banner;
        return null;
      },
      setAttribute: () => {},
      cloneNode: () => bannerSvgEl,
    } as unknown as SVGSVGElement;

    (globalThis as any).XMLSerializer = class {
      serializeToString() {
        return rawBanner;
      }
    };
    (globalThis as any).URL = {
      createObjectURL: (blob: Blob) => {
        capturedBlobs.push(blob);
        return "blob:mock-url";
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
        classList: { contains: (cls: string) => cls === "dark" },
        getAttribute: () => "dark",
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
              clicks.push({ href: anchor.href, download: anchor.download });
            },
          };
          return anchor;
        }
        if (tag === "canvas") {
          const canvas = {
            width: 0,
            height: 0,
            getContext: () => ({
              imageSmoothingEnabled: false,
              imageSmoothingQuality: "low",
              drawImage: () => {
                canvasWidth = canvas.width;
                canvasHeight = canvas.height;
                drewImage = true;
              },
            }),
            toDataURL: () => "data:image/png;base64,MOCKPNG",
          };
          return canvas;
        }
        return {};
      },
    };

    try {
      const svgOk = downloadSvgSource(bannerSvgEl, "sentinel-banner");
      expect(svgOk).toBe(true);
      expect(clicks[0]?.download).toBe("sentinel-banner.svg");

      const svgContent = await capturedBlobs[0].text();
      expect(svgContent).toContain('data-exported-theme="dark"');
      expect(svgContent).toContain("#CCFF00");
      expect(svgContent).not.toContain("var(--");

      const pngOk = await downloadSvgAsPng(bannerSvgEl, "sentinel-banner", 1024);
      expect(pngOk).toBe(true);
      expect(drewImage).toBe(true);
      expect(canvasWidth).toBe(1024);
      // 1200x450 aspect ratio -> Math.round(1024 * 450 / 1200) = 384
      expect(canvasHeight).toBe(384);
      expect(clicks[1]?.download).toBe("sentinel-banner.png");
    } finally {
      (globalThis as any).document = prevDoc;
      (globalThis as any).XMLSerializer = prevSerializer;
      (globalThis as any).URL = prevURL;
      (globalThis as any).Image = prevImage;
    }
  });
});
