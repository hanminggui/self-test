/**
 * Cognitive Identity & Avatar Traits Normalization Engine (avatarTraits.ts)
 *
 * Maps 4-dimensional psychometric metrics (d', M-ratio, Bias, Accuracy)
 * to 3 hierarchical visual tiers (L1 Foundation, L2 Advanced, L3 Apex),
 * and provides shared dual-theme design tokens for both live SVG morphing
 * and standalone SVG/PNG export.
 */

export interface CognitiveIdentityTraits {
  acuity_tier: 1 | 2 | 3;      // derived from d' (Perceptual Acuity & Sensitivity)
  metacog_tier: 1 | 2 | 3;     // derived from m_ratio (Metacognitive Efficiency)
  calibration_tier: 1 | 2 | 3; // derived from calibration_bias (Self-Knowledge Calibration)
  accuracy_tier: 1 | 2 | 3;    // derived from first_order_accuracy (Ground Reality Accuracy)
}

export interface AvatarMetricsInput {
  d_prime?: number | null;
  d_star?: number | null;
  m_ratio?: number | null;
  calibration_bias?: number | null;
  first_order_accuracy?: number | null;
}

export type AvatarVariant = "avatar" | "medal" | "portrait" | "banner";
export type AvatarTheme = "light" | "dark" | "auto";

export const DEFAULT_TRAITS: Readonly<CognitiveIdentityTraits> = {
  acuity_tier: 1,
  metacog_tier: 1,
  calibration_tier: 1,
  accuracy_tier: 1,
};

export const CANONICAL_QUADRANTS = [
  "Q1-CAL",
  "Q2-EVO",
  "Q3-SEN",
  "Q4-PIO",
  "Q5-RET",
  "Q6-GAM",
  "Q7-ARB",
  "Q8-DRI",
] as const;

export type CanonicalQuadrantCode = typeof CANONICAL_QUADRANTS[number];

export interface ArchetypeVisualMetadata {
  role_title: string;
  english_title: string;
  accent_color: string;
  secondary_color: string;
  cyber_color: string;
  surface_tint: string;
}

export const ARCHETYPE_METADATA: Record<CanonicalQuadrantCode, ArchetypeVisualMetadata> = {
  "Q1-CAL": {
    role_title: "人形外挂",
    english_title: "The Sovereign",
    accent_color: "#F59E0B",
    secondary_color: "#FB7185",
    cyber_color: "#CCFF00",
    surface_tint: "#FEF3C7",
  },
  "Q2-EVO": {
    role_title: "灵窍天开",
    english_title: "The Adaptive Learner",
    accent_color: "#10B981",
    secondary_color: "#38BDF8",
    cyber_color: "#00FFCC",
    surface_tint: "#D1FAE5",
  },
  "Q3-SEN": {
    role_title: "定海神针",
    english_title: "The Vigilant Sentinel",
    accent_color: "#3B82F6",
    secondary_color: "#818CF8",
    cyber_color: "#38BDF8",
    surface_tint: "#DBEAFE",
  },
  "Q4-PIO": {
    role_title: "飞龙在天",
    english_title: "The Audacious Pioneer",
    accent_color: "#EF4444",
    secondary_color: "#FBBF24",
    cyber_color: "#FF3366",
    surface_tint: "#FEE2E2",
  },
  "Q5-RET": {
    role_title: "大音希声",
    english_title: "The Anxious Retreater",
    accent_color: "#64748B",
    secondary_color: "#94A3B8",
    cyber_color: "#A7F3D0",
    surface_tint: "#F1F5F9",
  },
  "Q6-GAM": {
    role_title: "无畏先锋",
    english_title: "The Blind Gambler",
    accent_color: "#F97316",
    secondary_color: "#F43F5E",
    cyber_color: "#FFAA00",
    surface_tint: "#FFEDD5",
  },
  "Q7-ARB": {
    role_title: "奇策妙算",
    english_title: "The Pragmatic Arbitrageur",
    accent_color: "#8B5CF6",
    secondary_color: "#EC4899",
    cyber_color: "#D946EF",
    surface_tint: "#EDE9FE",
  },
  "Q8-DRI": {
    role_title: "随遇而安",
    english_title: "The Stochastic Drifter",
    accent_color: "#14B8A6",
    secondary_color: "#6366F1",
    cyber_color: "#38BDF8",
    surface_tint: "#CCFBF1",
  },
};

export const VARIANT_VIEWBOX: Record<AvatarVariant, string> = {
  avatar: "180 140 440 440",
  medal: "0 0 600 600",
  portrait: "0 0 800 1000",
  banner: "0 100 1200 450",
};

const QUADRANT_ALIAS_TABLE: Array<[readonly string[], CanonicalQuadrantCode]> = [
  [["SOVEREIGN", "CAL"], "Q1-CAL"],
  [["ADAPTIVE", "EVO"], "Q2-EVO"],
  [["SENTINEL", "SEN"], "Q3-SEN"],
  [["PIONEER", "PIO"], "Q4-PIO"],
  [["RETREATER", "RET"], "Q5-RET"],
  [["GAMBLER", "GAM"], "Q6-GAM"],
  [["ARBITRAGEUR", "ARB"], "Q7-ARB"],
  [["DRIFTER", "DRI"], "Q8-DRI"],
];

export function normalizeVariant(raw?: string | null): AvatarVariant {
  if (raw === "avatar" || raw === "medal" || raw === "portrait" || raw === "banner") {
    return raw;
  }
  return "avatar";
}

export function normalizeQuadrantCode(raw?: string | null): CanonicalQuadrantCode {
  if (!raw || typeof raw !== "string") return "Q1-CAL";
  const upper = raw.trim().toUpperCase();
  if (CANONICAL_QUADRANTS.includes(upper as CanonicalQuadrantCode)) {
    return upper as CanonicalQuadrantCode;
  }
  for (const [aliases, code] of QUADRANT_ALIAS_TABLE) {
    if (aliases.some((alias) => upper.includes(alias))) {
      return code;
    }
  }
  return "Q1-CAL";
}

export function sanitizeTier(value: unknown): 1 | 2 | 3 {
  return value === 1 || value === 2 || value === 3 ? value : 1;
}

export function sanitizeTraits(traits?: Partial<CognitiveIdentityTraits> | null): CognitiveIdentityTraits {
  if (!traits || typeof traits !== "object") {
    return { ...DEFAULT_TRAITS };
  }
  return {
    acuity_tier: sanitizeTier(traits.acuity_tier),
    metacog_tier: sanitizeTier(traits.metacog_tier),
    calibration_tier: sanitizeTier(traits.calibration_tier),
    accuracy_tier: sanitizeTier(traits.accuracy_tier),
  };
}

function toFiniteNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const num = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(num) ? num : null;
}

function resolveThresholdTier(
  value: number | null,
  min: number,
  max: number,
  tier2Threshold: number,
  tier3Threshold: number
): 1 | 2 | 3 {
  if (value === null || value < min || value > max) return 1;
  if (value >= tier3Threshold) return 3;
  if (value >= tier2Threshold) return 2;
  return 1;
}

export function parseAvatarTraits(metrics?: AvatarMetricsInput | null): CognitiveIdentityTraits {
  if (!metrics || typeof metrics !== "object") {
    return { ...DEFAULT_TRAITS };
  }

  const dPrime = toFiniteNumber(metrics.d_prime ?? metrics.d_star);
  const mRatio = toFiniteNumber(metrics.m_ratio);
  const bias = toFiniteNumber(metrics.calibration_bias);
  const accuracy = toFiniteNumber(metrics.first_order_accuracy);

  const absBias = bias !== null && Math.abs(bias) <= 1 ? Math.abs(bias) : null;
  let calibration_tier: 1 | 2 | 3 = 1;
  if (absBias !== null) {
    if (absBias <= 0.08) calibration_tier = 3;
    else if (absBias <= 0.22) calibration_tier = 2;
  }

  return {
    acuity_tier: resolveThresholdTier(dPrime, 0, 10, 1.2, 2.0),
    metacog_tier: resolveThresholdTier(mRatio, 0, 10, 0.7, 1.1),
    calibration_tier,
    accuracy_tier: resolveThresholdTier(accuracy, 0, 1, 0.65, 0.82),
  };
}

export interface AvatarThemeTokens {
  "--ink": string;
  "--bust-stroke": string;
  "--paper-bg": string;
  "--surface-tint": string;
  "--pri-gold": string;
  "--sec-coral": string;
  "--cyan-glow": string;
  "--neon-accent": string;
  "--arch-pri": string;
  "--arch-sec": string;
  "--arch-visor": string;
  "--muted-ink": string;
  "--stroke-bold": string;
  "--stroke-mid": string;
  "--stroke-thin": string;
}

/**
 * Resolves the exact CSS variable palette for an archetype in Light (Playful Dopamine)
 * or Dark (Acid Cyber) mode. Shared between live SVG rendering and standalone export.
 */
export function getAvatarThemeTokens(
  quad: CanonicalQuadrantCode,
  mode: "light" | "dark"
): AvatarThemeTokens {
  const meta = ARCHETYPE_METADATA[quad] || ARCHETYPE_METADATA["Q1-CAL"];

  if (mode === "dark") {
    return {
      "--ink": "#FFFFFF",
      "--bust-stroke": meta.cyber_color,
      "--paper-bg": "#08080C",
      "--surface-tint": "#12121C",
      "--pri-gold": "#CCFF00",
      "--sec-coral": "#FF3366",
      "--cyan-glow": "#38BDF8",
      "--neon-accent": meta.cyber_color,
      "--arch-pri": meta.cyber_color,
      "--arch-sec": meta.secondary_color,
      "--arch-visor": "#0E0E16",
      "--muted-ink": "#64748B",
      "--stroke-bold": "2.5px",
      "--stroke-mid": "1.5px",
      "--stroke-thin": "1px",
    };
  }

  return {
    "--ink": "#1C1917",
    "--bust-stroke": "#1C1917",
    "--paper-bg": "#FFFDF8",
    "--surface-tint": meta.surface_tint,
    "--pri-gold": "#F59E0B",
    "--sec-coral": "#FB7185",
    "--cyan-glow": "#0284C7",
    "--neon-accent": meta.accent_color,
    "--arch-pri": meta.accent_color,
    "--arch-sec": meta.secondary_color,
    "--arch-visor": "#1C1917",
    "--muted-ink": "#78716C",
    "--stroke-bold": "3px",
    "--stroke-mid": "2px",
    "--stroke-thin": "1.2px",
  };
}

export function getIdentityVisualSignature(
  quadrantCode?: string | null,
  traits?: Partial<CognitiveIdentityTraits> | null
): string {
  const quad = normalizeQuadrantCode(quadrantCode);
  const t = sanitizeTraits(traits);
  return `${quad}:T${t.acuity_tier}-T${t.metacog_tier}-T${t.calibration_tier}-T${t.accuracy_tier}`;
}

export interface MergedCognitiveIdentity {
  signature: string;
  representative: {
    session_id: string;
    quadrant_code: CanonicalQuadrantCode;
    traits: CognitiveIdentityTraits;
    unlocked_at: string;
  };
  session_ids: string[];
  count: number;
  latest_unlocked_at: string;
}

function compareUnlockedAt(a: string, b: string): number {
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (Number.isFinite(ta) && Number.isFinite(tb)) {
    return ta - tb;
  }
  return a.localeCompare(b);
}

/**
 * Merges visually identical Cognitive Identities (same quadrant_code + identical 4D tiers)
 * while preserving first-appearance order and retaining all underlying session_ids.
 */
export function mergeDuplicateIdentities<
  T extends {
    session_id: string;
    quadrant_code: string;
    traits: CognitiveIdentityTraits;
    unlocked_at: string;
  },
>(
  identities: readonly T[],
  equippedSessionId?: string | null
): MergedCognitiveIdentity[] {
  interface GroupAccumulator {
    signature: string;
    newestCandidate: MergedCognitiveIdentity["representative"];
    equippedCandidate: MergedCognitiveIdentity["representative"] | null;
    session_ids: string[];
    seenIds: Set<string>;
    latest_unlocked_at: string;
  }

  const groupMap = new Map<string, GroupAccumulator>();
  const orderedGroups: GroupAccumulator[] = [];

  for (const item of identities) {
    const quad = normalizeQuadrantCode(item.quadrant_code);
    const cleanTraits = sanitizeTraits(item.traits);
    const signature = getIdentityVisualSignature(quad, cleanTraits);
    const candidate: MergedCognitiveIdentity["representative"] = {
      session_id: item.session_id,
      quadrant_code: quad,
      traits: cleanTraits,
      unlocked_at: item.unlocked_at,
    };

    let group = groupMap.get(signature);
    if (!group) {
      group = {
        signature,
        newestCandidate: candidate,
        equippedCandidate:
          equippedSessionId && item.session_id === equippedSessionId ? candidate : null,
        session_ids: [item.session_id],
        seenIds: new Set([item.session_id]),
        latest_unlocked_at: item.unlocked_at,
      };
      groupMap.set(signature, group);
      orderedGroups.push(group);
      continue;
    }

    if (!group.seenIds.has(item.session_id)) {
      group.seenIds.add(item.session_id);
      group.session_ids.push(item.session_id);
    }

    if (compareUnlockedAt(item.unlocked_at, group.latest_unlocked_at) > 0) {
      group.latest_unlocked_at = item.unlocked_at;
      group.newestCandidate = candidate;
    }

    if (equippedSessionId && item.session_id === equippedSessionId) {
      group.equippedCandidate = candidate;
    }
  }

  return orderedGroups.map((group) => ({
    signature: group.signature,
    representative: group.equippedCandidate ?? group.newestCandidate,
    session_ids: group.session_ids,
    count: group.session_ids.length,
    latest_unlocked_at: group.latest_unlocked_at,
  }));
}
