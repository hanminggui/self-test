import React, { useId, useMemo } from "react";
import {
  normalizeQuadrantCode,
  normalizeVariant,
  parseAvatarTraits,
  sanitizeTraits,
  getAvatarThemeTokens,
  VARIANT_VIEWBOX,
  type AvatarMetricsInput,
  type AvatarVariant,
  type AvatarTheme,
  type CognitiveIdentityTraits,
  type CanonicalQuadrantCode,
} from "./avatarTraits";
import { ArchetypeBust } from "./archetypeBusts";
import { useLocale } from "../../contexts/LocaleContext";
import { getArchetypeDefinition } from "../../../backend/archetype_matrix";

export interface CompositeArchetypeAvatarProps {
  quadrantCode?: string | null;
  traits?: Partial<CognitiveIdentityTraits> | null;
  metrics?: AvatarMetricsInput | null;
  variant?: AvatarVariant;
  theme?: AvatarTheme;
  locked?: boolean;
  size?: number | string;
  className?: string;
  title?: string;
  showAnimation?: boolean;
  idPrefix?: string;
  preserveAspectRatio?: string;
}

interface ViewportConfig {
  cx: number;
  cy: number;
  bustScale: number;
  ringScale: number;
}

const VIEWPORT_CONFIG: Record<AvatarVariant, ViewportConfig> = {
  avatar: { cx: 400, cy: 360, bustScale: 0.94, ringScale: 0.78 },
  medal: { cx: 300, cy: 300, bustScale: 0.96, ringScale: 0.92 },
  portrait: { cx: 400, cy: 460, bustScale: 1.15, ringScale: 1.05 },
  banner: { cx: 880, cy: 325, bustScale: 1.02, ringScale: 0.80 },
};

function formatTokenBlock(tokens: Record<string, string>): string {
  return Object.entries(tokens)
    .map(([k, v]) => `${k}: ${v};`)
    .join("\n            ");
}

function renderRectangularFrame(params: {
  cx: number;
  cy: number;
  halfW: number;
  halfH: number;
  outerPad: number;
  outerRx: number;
  innerRx: number;
  clipId: string;
  locked: boolean;
  tintOpacity: string;
  bustScale: number;
  quad: CanonicalQuadrantCode;
  maskId?: string;
}) {
  const {
    cx,
    cy,
    halfW,
    halfH,
    outerPad,
    outerRx,
    innerRx,
    clipId,
    locked,
    tintOpacity,
    bustScale,
    quad,
    maskId,
  } = params;

  return (
    <>
      <rect
        x={cx - halfW - outerPad}
        y={cy - halfH - outerPad}
        width={(halfW + outerPad) * 2}
        height={(halfH + outerPad) * 2}
        rx={outerRx}
        fill="var(--paper-bg)"
        stroke={locked ? "var(--muted-ink)" : "var(--bust-stroke)"}
        strokeWidth="var(--stroke-bold)"
        strokeDasharray={locked ? "10 8" : undefined}
      />
      <g clipPath={`url(#${clipId})`}>
        {!locked && (
          <rect
            x={cx - halfW}
            y={cy - halfH}
            width={halfW * 2}
            height={halfH * 2}
            fill="var(--surface-tint)"
            opacity={tintOpacity}
          />
        )}
        <ArchetypeBust
          quadrantCode={quad}
          cx={cx}
          cy={cy}
          locked={locked}
          scale={bustScale}
        />
        {maskId && (
          <rect
            x={cx - halfW}
            y={cy + Math.round(halfH * 0.5)}
            width={halfW * 2}
            height={Math.round(halfH * 0.5)}
            fill={`url(#${maskId})`}
            opacity={locked ? "0.2" : "0.65"}
          />
        )}
      </g>
      <rect
        x={cx - halfW}
        y={cy - halfH}
        width={halfW * 2}
        height={halfH * 2}
        rx={innerRx}
        fill="none"
        stroke={locked ? "var(--muted-ink)" : "var(--bust-stroke)"}
        strokeWidth="var(--stroke-bold)"
        strokeDasharray={locked ? "10 8" : undefined}
      />
    </>
  );
}

export const CompositeArchetypeAvatar: React.FC<CompositeArchetypeAvatarProps> = ({
  quadrantCode,
  traits: directTraits,
  metrics,
  variant: rawVariant = "avatar",
  theme = "auto",
  locked = false,
  size,
  className = "",
  title,
  showAnimation = true,
  idPrefix,
  preserveAspectRatio,
}) => {
  const reactId = useId();
  const { locale } = useLocale();

  const scopeId = useMemo(() => {
    const clean = (idPrefix || reactId).replace(/[^a-zA-Z0-9_-]/g, "");
    return `cav-${clean || "inst"}`;
  }, [idPrefix, reactId]);

  const quad: CanonicalQuadrantCode = useMemo(
    () => normalizeQuadrantCode(quadrantCode),
    [quadrantCode]
  );

  const variant: AvatarVariant = useMemo(
    () => normalizeVariant(rawVariant),
    [rawVariant]
  );

  const archDef = useMemo(
    () => getArchetypeDefinition(quad, locale),
    [quad, locale]
  );

  const resolvedTraits: CognitiveIdentityTraits = useMemo(() => {
    if (directTraits && typeof directTraits === "object") {
      const hasAnyTier =
        directTraits.acuity_tier !== undefined ||
        directTraits.metacog_tier !== undefined ||
        directTraits.calibration_tier !== undefined ||
        directTraits.accuracy_tier !== undefined;
      if (hasAnyTier) {
        return sanitizeTraits(directTraits);
      }
    }
    return parseAvatarTraits(metrics);
  }, [directTraits, metrics]);

  const viewBox = VARIANT_VIEWBOX[variant];
  const { cx, cy, bustScale, ringScale } = VIEWPORT_CONFIG[variant];

  const lightTokens = useMemo(() => getAvatarThemeTokens(quad, "light"), [quad]);
  const darkTokens = useMemo(() => getAvatarThemeTokens(quad, "dark"), [quad]);

  const ids = useMemo(
    () => ({
      dopamineShadow: `${scopeId}-dopamine-shadow`,
      cyberGlow: `${scopeId}-cyber-glow`,
      innerBevel: `${scopeId}-inner-bevel`,
      portraitMask: `${scopeId}-portrait-mask`,
      circleClip: `${scopeId}-circle-clip`,
      portraitClip: `${scopeId}-portrait-clip`,
      bannerClip: `${scopeId}-banner-clip`,
      spinCw: `${scopeId}-spin-cw`,
      spinCcw: `${scopeId}-spin-ccw`,
      pulseFlair: `${scopeId}-pulse-flair`,
      hudScan: `${scopeId}-hud-scan`,
    }),
    [scopeId]
  );

  const sizeAttr =
    size === undefined
      ? undefined
      : typeof size === "number"
        ? `${size}px`
        : size;

  const themeClass =
    theme === "light" ? "theme-light" : theme === "dark" ? "theme-dark" : "theme-auto";

  const animate = showAnimation && !locked;
  const circleRadius = variant === "medal" ? 185 : 174;
  const ringR1 = Math.round(212 * ringScale);
  const ringR2 = Math.round(236 * ringScale);
  const ringR3 = Math.round(268 * ringScale);

  const scopedCss = `
    #${scopeId} {
      ${formatTokenBlock(lightTokens as unknown as Record<string, string>)}
      font-family: ui-sans-serif, system-ui, sans-serif;
    }
    :host-context(html.dark) #${scopeId}.theme-auto,
    html.dark #${scopeId}.theme-auto,
    #${scopeId}.theme-dark {
      ${formatTokenBlock(darkTokens as unknown as Record<string, string>)}
    }
    #${scopeId} .layer-bust-fx {
      filter: url(#${ids.dopamineShadow});
    }
    :host-context(html.dark) #${scopeId}.theme-auto .layer-bust-fx,
    html.dark #${scopeId}.theme-auto .layer-bust-fx,
    #${scopeId}.theme-dark .layer-bust-fx {
      filter: url(#${ids.cyberGlow});
    }
    :host-context(html.dark) #${scopeId}.theme-auto .layer-particle-fx,
    html.dark #${scopeId}.theme-auto .layer-particle-fx,
    #${scopeId}.theme-dark .layer-particle-fx {
      filter: url(#${ids.cyberGlow});
    }
    @keyframes ${ids.spinCw} {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    @keyframes ${ids.spinCcw} {
      from { transform: rotate(0deg); }
      to { transform: rotate(-360deg); }
    }
    @keyframes ${ids.pulseFlair} {
      0%, 100% { opacity: 0.8; transform: scale(1); }
      50% { opacity: 1; transform: scale(1.03); }
    }
    @keyframes ${ids.hudScan} {
      0%, 100% { opacity: 0.45; }
      50% { opacity: 1; }
    }
    #${scopeId} .spin-clockwise {
      transform-origin: ${cx}px ${cy}px;
      animation: ${ids.spinCw} 20s linear infinite;
    }
    #${scopeId} .spin-counter {
      transform-origin: ${cx}px ${cy}px;
      animation: ${ids.spinCcw} 28s linear infinite;
    }
    #${scopeId} .pulse-aura {
      transform-origin: ${cx}px ${cy}px;
      animation: ${ids.pulseFlair} 4s ease-in-out infinite;
    }
    #${scopeId} .hud-blinker {
      animation: ${ids.hudScan} 2s ease-in-out infinite;
    }
  `;

  const gridCount = resolvedTraits.accuracy_tier === 3 ? 5 : resolvedTraits.accuracy_tier === 2 ? 3 : 2;
  const gridStep = variant === "banner" ? 72 : 110;

  return (
    <svg
      id={scopeId}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={viewBox}
      preserveAspectRatio={preserveAspectRatio}
      width={sizeAttr}
      height={sizeAttr}
      className={`composite-avatar-engine select-none ${themeClass} ${className}`.trim()}
      data-archetype={quad}
      data-variant={variant}
      data-locked={locked ? "true" : "false"}
      data-tier-acuity={resolvedTraits.acuity_tier}
      data-tier-metacog={resolvedTraits.metacog_tier}
      data-tier-calibration={resolvedTraits.calibration_tier}
      data-tier-accuracy={resolvedTraits.accuracy_tier}
      role="img"
      aria-label={title || `Cognitive Identity: ${archDef.role_title}`}
    >
      {title && <title>{title}</title>}
      <defs>
        <style>{scopedCss}</style>

        <filter id={ids.dopamineShadow} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="6" stdDeviation="0" floodColor="#1C1917" floodOpacity="1" />
        </filter>
        <filter id={ids.cyberGlow} x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor={darkTokens["--neon-accent"]} floodOpacity="0.65" />
          <feDropShadow dx="0" dy="0" stdDeviation="12" floodColor={darkTokens["--cyan-glow"]} floodOpacity="0.35" />
        </filter>
        <filter id={ids.innerBevel}>
          <feGaussianBlur in="SourceAlpha" stdDeviation="3" result="blur" />
          <feOffset dy="3" dx="0" />
          <feComposite in2="SourceAlpha" operator="arithmetic" k2="-1" k3="1" result="shadowDiff" />
          <feFlood floodColor="#000000" floodOpacity="0.3" />
          <feComposite in2="shadowDiff" operator="in" />
          <feComposite in2="SourceGraphic" operator="over" />
        </filter>

        <linearGradient id={ids.portraitMask} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--paper-bg)" stopOpacity="0" />
          <stop offset="100%" stopColor="var(--paper-bg)" stopOpacity="0.65" />
        </linearGradient>

        <clipPath id={ids.circleClip}>
          <circle cx={cx} cy={cy} r={circleRadius} />
        </clipPath>
        <clipPath id={ids.portraitClip}>
          <rect x={cx - 240} y={cy - 280} width="480" height="560" rx="36" />
        </clipPath>
        <clipPath id={ids.bannerClip}>
          <rect x={cx - 300} y={cy - 205} width="600" height="410" rx="28" />
        </clipPath>
      </defs>

      {/* ======================================================== */}
      {/* LAYER 0: Accuracy Tier Forcefield Aura & Grid Lattice    */}
      {/* ======================================================== */}
      <g
        data-layer="0-accuracy-aura"
        className={animate ? "pulse-aura" : undefined}
      >
        {!locked && (
          <g opacity={resolvedTraits.accuracy_tier === 3 ? "0.32" : resolvedTraits.accuracy_tier === 2 ? "0.24" : "0.14"}>
            {Array.from({ length: gridCount }, (_, idx) => {
              const offset = (idx - (gridCount - 1) / 2) * gridStep;
              const xStart = variant === "banner" ? 20 : cx - Math.round(280 * ringScale);
              const xEnd = variant === "banner" ? 1180 : cx + Math.round(280 * ringScale);
              return (
                <line
                  key={`lattice-h-${idx}`}
                  x1={xStart}
                  y1={cy + offset}
                  x2={xEnd}
                  y2={cy + offset}
                  stroke="var(--arch-pri)"
                  strokeWidth="1"
                  strokeDasharray="6 10"
                />
              );
            })}
          </g>
        )}

        {locked ? (
          <circle
            cx={cx}
            cy={cy}
            r={ringR1}
            fill="none"
            stroke="var(--muted-ink)"
            strokeWidth="1.5"
            strokeDasharray="6 6"
            opacity="0.4"
          />
        ) : (
          <>
            {resolvedTraits.accuracy_tier >= 1 && (
              <circle
                cx={cx}
                cy={cy}
                r={ringR1}
                fill="none"
                stroke="var(--pri-gold)"
                strokeWidth="var(--stroke-thin)"
                strokeDasharray="6 6"
                opacity="0.55"
              />
            )}
            {resolvedTraits.accuracy_tier >= 2 && (
              <>
                {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
                  const rad = (deg * Math.PI) / 180;
                  const innerR = Math.round(192 * ringScale);
                  const outerR = Math.round(244 * ringScale);
                  return (
                    <line
                      key={deg}
                      x1={cx + Math.cos(rad) * innerR}
                      y1={cy + Math.sin(rad) * innerR}
                      x2={cx + Math.cos(rad) * outerR}
                      y2={cy + Math.sin(rad) * outerR}
                      stroke={deg % 90 === 0 ? "var(--sec-coral)" : "var(--pri-gold)"}
                      strokeWidth={deg % 90 === 0 ? "3" : "1.5"}
                      strokeLinecap="round"
                      opacity="0.8"
                    />
                  );
                })}
              </>
            )}
            {resolvedTraits.accuracy_tier === 3 && (
              <circle
                cx={cx}
                cy={cy}
                r={ringR3}
                fill="none"
                stroke="var(--neon-accent)"
                strokeWidth="2"
                strokeDasharray="16 8 4 8"
                opacity="0.75"
              />
            )}
          </>
        )}
      </g>

      {/* ======================================================== */}
      {/* LAYER 1: Metacog M-ratio Astrolabe Rings                 */}
      {/* ======================================================== */}
      <g data-layer="1-metacog-astrolabe">
        {!locked && resolvedTraits.metacog_tier >= 1 && (
          <g className={animate ? "spin-clockwise" : undefined}>
            <circle
              cx={cx}
              cy={cy}
              r={ringR1 - 12}
              fill="none"
              stroke="var(--ink)"
              strokeWidth="var(--stroke-mid)"
              strokeDasharray="14 8"
            />
            <circle cx={cx} cy={cy - (ringR1 - 12)} r="6" fill="var(--pri-gold)" stroke="var(--ink)" strokeWidth="2" />
            <circle cx={cx + (ringR1 - 12)} cy={cy} r="6" fill="var(--sec-coral)" stroke="var(--ink)" strokeWidth="2" />
            <circle cx={cx} cy={cy + (ringR1 - 12)} r="6" fill="var(--pri-gold)" stroke="var(--ink)" strokeWidth="2" />
            <circle cx={cx - (ringR1 - 12)} cy={cy} r="6" fill="var(--sec-coral)" stroke="var(--ink)" strokeWidth="2" />
          </g>
        )}
        {!locked && resolvedTraits.metacog_tier >= 2 && (
          <g className={animate ? "spin-counter" : undefined}>
            <ellipse
              cx={cx}
              cy={cy}
              rx={ringR2}
              ry={Math.round(115 * ringScale)}
              fill="none"
              stroke="var(--cyan-glow)"
              strokeWidth="1.8"
              strokeDasharray="8 6"
              opacity="0.85"
              transform={`rotate(28 ${cx} ${cy})`}
            />
          </g>
        )}
        {!locked && resolvedTraits.metacog_tier === 3 && (
          <g className={animate ? "spin-clockwise" : undefined}>
            <ellipse
              cx={cx}
              cy={cy}
              rx={ringR2 + 10}
              ry={Math.round(126 * ringScale)}
              fill="none"
              stroke="var(--pri-gold)"
              strokeWidth="2"
              strokeDasharray="10 5"
              opacity="0.9"
              transform={`rotate(-32 ${cx} ${cy})`}
            />
            {[45, 135, 225, 315].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const nodeR = ringR2 - 8;
              const nx = cx + Math.cos(rad) * nodeR;
              const ny = cy + Math.sin(rad) * nodeR;
              return (
                <polygon
                  key={deg}
                  points={`${nx},${ny - 6} ${nx + 6},${ny} ${nx},${ny + 6} ${nx - 6},${ny}`}
                  fill="var(--neon-accent)"
                  stroke="var(--ink)"
                  strokeWidth="1.5"
                />
              );
            })}
          </g>
        )}
      </g>

      {/* ======================================================== */}
      {/* LAYER 2: Pure-Vector Cyber-Totem Bust & Frame            */}
      {/* ======================================================== */}
      <g
        data-layer="2-character-illustration"
        className={locked ? undefined : "layer-bust-fx"}
      >
        {variant === "avatar" && (
          <>
            <circle
              cx={cx}
              cy={cy}
              r={circleRadius + 6}
              fill="var(--paper-bg)"
              stroke={locked ? "var(--muted-ink)" : "var(--bust-stroke)"}
              strokeWidth="var(--stroke-bold)"
              strokeDasharray={locked ? "8 6" : undefined}
            />
            <g clipPath={`url(#${ids.circleClip})`}>
              {!locked && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={circleRadius}
                  fill="var(--surface-tint)"
                  opacity="0.35"
                />
              )}
              <ArchetypeBust
                quadrantCode={quad}
                cx={cx}
                cy={cy}
                locked={locked}
                scale={bustScale}
              />
            </g>
            <circle
              cx={cx}
              cy={cy}
              r={circleRadius}
              fill="none"
              stroke={locked ? "var(--muted-ink)" : "var(--bust-stroke)"}
              strokeWidth="var(--stroke-bold)"
              strokeDasharray={locked ? "8 6" : undefined}
            />
          </>
        )}

        {variant === "medal" && (
          <>
            <path
              d={`M ${cx - 36} ${cy - 245} L ${cx} ${cy - 282} L ${cx + 36} ${cy - 245} Z`}
              fill={locked ? "none" : "var(--sec-coral)"}
              stroke={locked ? "var(--muted-ink)" : "var(--bust-stroke)"}
              strokeWidth="var(--stroke-bold)"
              strokeDasharray={locked ? "6 4" : undefined}
            />
            <circle
              cx={cx}
              cy={cy - 254}
              r="11"
              fill="var(--paper-bg)"
              stroke={locked ? "var(--muted-ink)" : "var(--bust-stroke)"}
              strokeWidth="2.5"
            />
            <circle
              cx={cx}
              cy={cy}
              r="224"
              fill="var(--paper-bg)"
              stroke={locked ? "var(--muted-ink)" : "var(--bust-stroke)"}
              strokeWidth="4"
              strokeDasharray={locked ? "10 6" : undefined}
            />
            <circle
              cx={cx}
              cy={cy}
              r="208"
              fill="none"
              stroke={locked ? "var(--muted-ink)" : "var(--pri-gold)"}
              strokeWidth="3"
              strokeDasharray="8 6"
            />
            <g clipPath={`url(#${ids.circleClip})`}>
              {!locked && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={circleRadius}
                  fill="var(--surface-tint)"
                  opacity="0.32"
                />
              )}
              <ArchetypeBust
                quadrantCode={quad}
                cx={cx}
                cy={cy - 10}
                locked={locked}
                scale={bustScale}
              />
            </g>
            <rect
              x={cx - 122}
              y={cy + 165}
              width="244"
              height="38"
              rx="12"
              fill="var(--paper-bg)"
              stroke={locked ? "var(--muted-ink)" : "var(--bust-stroke)"}
              strokeWidth="2.5"
              strokeDasharray={locked ? "6 4" : undefined}
            />
            <text
              x={cx}
              y={cy + 190}
              textAnchor="middle"
              fill={locked ? "var(--muted-ink)" : "var(--ink)"}
              fontWeight="900"
              fontSize="14"
              letterSpacing="1.5"
            >
              {archDef.role_title}
            </text>
          </>
        )}

        {variant === "portrait" &&
          renderRectangularFrame({
            cx,
            cy,
            halfW: 240,
            halfH: 280,
            outerPad: 8,
            outerRx: 40,
            innerRx: 36,
            clipId: ids.portraitClip,
            locked,
            tintOpacity: "0.28",
            bustScale,
            quad,
            maskId: ids.portraitMask,
          })}

        {variant === "banner" &&
          renderRectangularFrame({
            cx,
            cy,
            halfW: 300,
            halfH: 205,
            outerPad: 6,
            outerRx: 32,
            innerRx: 28,
            clipId: ids.bannerClip,
            locked,
            tintOpacity: "0.25",
            bustScale,
            quad,
          })}
      </g>

      {/* ======================================================== */}
      {/* LAYER 3: Calibration Bias Pectoral Crest                 */}
      {/* ======================================================== */}
      <g
        data-layer="3-calibration-crest"
        filter={locked ? undefined : `url(#${ids.innerBevel})`}
      >
        {!locked && (
          <g transform={`translate(${cx}, ${cy + Math.round(104 * bustScale)}) scale(${bustScale})`}>
            {resolvedTraits.calibration_tier === 1 && (
              <>
                <polygon
                  points="0,-13 13,0 0,13 -13,0"
                  fill="var(--paper-bg)"
                  stroke="var(--ink)"
                  strokeWidth="2"
                />
                <circle cx="0" cy="0" r="4.5" fill="var(--arch-pri)" />
              </>
            )}
            {resolvedTraits.calibration_tier >= 2 && (
              <>
                <circle cx="0" cy="0" r="22" fill="var(--paper-bg)" stroke="var(--ink)" strokeWidth="2.5" />
                <circle cx="0" cy="0" r="15" fill="var(--pri-gold)" stroke="var(--ink)" strokeWidth="1.5" />
                <path
                  d="M -9 -4 L 9 4 M -9 4 L 9 -4 M 0 -11 L 0 11"
                  stroke="var(--ink)"
                  strokeWidth="1.5"
                />
              </>
            )}
            {resolvedTraits.calibration_tier === 3 && (
              <>
                <path
                  d="M -22 -2 C -38 -15, -48 2, -26 12 Z"
                  fill="var(--pri-gold)"
                  stroke="var(--ink)"
                  strokeWidth="1.8"
                />
                <path
                  d="M 22 -2 C 38 -15, 48 2, 26 12 Z"
                  fill="var(--pri-gold)"
                  stroke="var(--ink)"
                  strokeWidth="1.8"
                />
              </>
            )}
          </g>
        )}
      </g>

      {/* ======================================================== */}
      {/* LAYER 4: Acuity d' Ocular HUD Reticle                    */}
      {/* ======================================================== */}
      <g data-layer="4-acuity-ocular-hud">
        {!locked && (
          <g
            className={animate && resolvedTraits.acuity_tier >= 2 ? "hud-blinker" : undefined}
            transform={`translate(${cx + Math.round(24 * bustScale)}, ${cy - Math.round(26 * bustScale)}) scale(${bustScale})`}
          >
            {resolvedTraits.acuity_tier === 1 && (
              <>
                <circle cx="0" cy="0" r="10" fill="none" stroke="var(--neon-accent)" strokeWidth="1.4" opacity="0.7" />
                <circle cx="0" cy="0" r="2.5" fill="var(--neon-accent)" />
              </>
            )}
            {resolvedTraits.acuity_tier >= 2 && (
              <>
                <circle
                  cx="0"
                  cy="0"
                  r="20"
                  fill="none"
                  stroke="var(--neon-accent)"
                  strokeWidth="1.8"
                  strokeDasharray="4 2"
                />
                <circle cx="0" cy="0" r="4.5" fill="var(--sec-coral)" />
                <line x1="-26" y1="0" x2="-20" y2="0" stroke="var(--neon-accent)" strokeWidth="2" />
                <line x1="20" y1="0" x2="26" y2="0" stroke="var(--neon-accent)" strokeWidth="2" />
                <line x1="0" y1="-26" x2="0" y2="-20" stroke="var(--neon-accent)" strokeWidth="2" />
                <line x1="0" y1="20" x2="0" y2="26" stroke="var(--neon-accent)" strokeWidth="2" />
              </>
            )}
            {resolvedTraits.acuity_tier === 3 && (
              <g transform="translate(-24, -48)">
                <polygon
                  points="0,-11 11,0 0,11 -11,0"
                  fill="var(--pri-gold)"
                  stroke="var(--ink)"
                  strokeWidth="1.8"
                />
                <circle cx="0" cy="0" r="3.5" fill="var(--neon-accent)" />
                <line x1="-16" y1="0" x2="16" y2="0" stroke="var(--neon-accent)" strokeWidth="1.2" />
              </g>
            )}
          </g>
        )}
      </g>

      {/* ======================================================== */}
      {/* LAYER 5: Foreground Particle & Theme Filter Layer        */}
      {/* ======================================================== */}
      <g
        data-layer="5-foreground-particles"
        className={!locked && resolvedTraits.accuracy_tier >= 2 ? "layer-particle-fx" : undefined}
      >
        {!locked && (
          <>
            <polygon
              points={`${cx - 125},${cy - 115} ${cx - 119},${cy - 109} ${cx - 125},${cy - 103} ${cx - 131},${cy - 109}`}
              fill="var(--neon-accent)"
              opacity="0.85"
            />
            <polygon
              points={`${cx + 128},${cy - 98} ${cx + 133},${cy - 93} ${cx + 128},${cy - 88} ${cx + 123},${cy - 93}`}
              fill="var(--sec-coral)"
              opacity="0.85"
            />
            {(resolvedTraits.acuity_tier === 3 || resolvedTraits.metacog_tier === 3) && (
              <>
                <circle cx={cx - 142} cy={cy + 34} r="3.5" fill="var(--pri-gold)" opacity="0.9" />
                <circle cx={cx + 142} cy={cy + 44} r="3.5" fill="var(--cyan-glow)" opacity="0.9" />
              </>
            )}
          </>
        )}
      </g>
    </svg>
  );
};
