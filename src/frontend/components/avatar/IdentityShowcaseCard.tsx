import React, { useState, useRef } from "react";
import {
  Sparkles,
  Download,
  Award,
  Layers,
  Crown,
  Maximize2,
  Image as ImageIcon,
  AlertCircle,
} from "lucide-react";
import { CompositeArchetypeAvatar } from "./CompositeArchetypeAvatar";
import {
  parseAvatarTraits,
  sanitizeTraits,
  normalizeQuadrantCode,
  type AvatarVariant,
  type AvatarTheme,
  type CognitiveIdentityTraits,
} from "./avatarTraits";
import { downloadSvgAsPng, downloadSvgSource } from "./avatarExport";
import { useLocale } from "../../contexts/LocaleContext";
import { getArchetypeDefinition } from "../../../backend/archetype_matrix";

export interface IdentityShowcaseCardProps {
  quadrantCode: string;
  metrics?: any;
  traits?: Partial<CognitiveIdentityTraits> | null;
  subjectName?: string;
  praiseTagline?: string;
  theme?: AvatarTheme;
  className?: string;
}

export const IdentityShowcaseCard: React.FC<IdentityShowcaseCardProps> = ({
  quadrantCode,
  metrics,
  traits: directTraits,
  praiseTagline,
  theme = "auto",
  className = "",
}) => {
  const { locale, t } = useLocale();
  const [activeTab, setActiveTab] = useState<AvatarVariant>("portrait");
  const [downloadSuccess, setDownloadSuccess] = useState<"png" | "svg" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const showcaseBoxRef = useRef<HTMLDivElement | null>(null);

  const quad = normalizeQuadrantCode(quadrantCode);
  const archDef = getArchetypeDefinition(quad, locale);
  const resolvedTraits: CognitiveIdentityTraits = directTraits
    ? sanitizeTraits(directTraits)
    : parseAvatarTraits(metrics);

  const explicitExportTheme = theme === "light" || theme === "dark" ? theme : undefined;

  const handleDownload = async (format: "png" | "svg") => {
    const el = showcaseBoxRef.current?.querySelector("svg") as SVGSVGElement | null;
    if (!el) return;
    setExportError(null);

    const baseName = `${quad.toLowerCase()}-${activeTab}`;
    const ok =
      format === "png"
        ? await downloadSvgAsPng(el, `${baseName}-1024.png`, 1024, { theme: explicitExportTheme })
        : downloadSvgSource(el, `${baseName}.svg`, { theme: explicitExportTheme });

    if (ok) {
      setDownloadSuccess(format);
      setTimeout(() => setDownloadSuccess(null), 2500);
    } else {
      setExportError(t.identityShowcase.exportFailed);
    }
  };

  const tierLabels = {
    acuity:
      resolvedTraits.acuity_tier === 3
        ? t.identityShowcase.acuityTier3
        : resolvedTraits.acuity_tier === 2
          ? t.identityShowcase.acuityTier2
          : t.identityShowcase.acuityTier1,
    metacog:
      resolvedTraits.metacog_tier === 3
        ? t.identityShowcase.metacogTier3
        : resolvedTraits.metacog_tier === 2
          ? t.identityShowcase.metacogTier2
          : t.identityShowcase.metacogTier1,
    calibration:
      resolvedTraits.calibration_tier === 3
        ? t.identityShowcase.calibrationTier3
        : resolvedTraits.calibration_tier === 2
          ? t.identityShowcase.calibrationTier2
          : t.identityShowcase.calibrationTier1,
    accuracy:
      resolvedTraits.accuracy_tier === 3
        ? t.identityShowcase.accuracyTier3
        : resolvedTraits.accuracy_tier === 2
          ? t.identityShowcase.accuracyTier2
          : t.identityShowcase.accuracyTier1,
  };

  const viewTabs = [
    { id: "portrait", label: t.identityShowcase.tabPortrait, icon: Maximize2 },
    { id: "avatar", label: t.identityShowcase.tabAvatar, icon: ImageIcon },
    { id: "medal", label: t.identityShowcase.tabMedal, icon: Award },
    { id: "banner", label: t.identityShowcase.tabBanner, icon: Layers },
  ] as const;

  const isZh = locale === "zh-CN";

  return (
    <div
      className={`rounded-[32px] bg-white dark:bg-[#0E0E16] border-[2.5px] border-stone-900 dark:border-white/20 shadow-[0_8px_0_#1c1917] dark:shadow-[6px_6px_0px_#CCFF00] overflow-hidden p-5 sm:p-8 space-y-6 ${className}`}
    >
      {/* Header Tagline & Identity Ribbon */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-stone-900/10 dark:border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#FEF3C7] dark:bg-[#12121C] border-2 border-stone-900 dark:border-[#CCFF00] flex items-center justify-center shrink-0 text-amber-600 dark:text-[#CCFF00] shadow-[0_2px_0_#1c1917] dark:shadow-none">
            <Crown className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-mono font-black uppercase text-stone-500 dark:text-[#CCFF00]">
              {quad} · {t.identityShowcase.exclusiveBadge}
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-stone-950 dark:text-white">
              {archDef.role_title}{" "}
              {isZh && archDef.english_title ? (
                <span className="text-sm font-bold text-stone-500">({archDef.english_title})</span>
              ) : null}
            </h2>
          </div>
        </div>

        {/* View Switcher Pills */}
        <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-[#FFFBEB] dark:bg-[#12121C] border-2 border-stone-900 dark:border-white/20 self-start sm:self-center flex-wrap">
          {viewTabs.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                  isActive
                    ? "bg-[#1C1917] text-[#FFFDF8] dark:bg-[#CCFF00] dark:text-[#08080C] shadow-sm"
                    : "text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Visual Presentation Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left Side: Dynamic Character Visual Canvas */}
        <div className="lg:col-span-7 flex flex-col items-center justify-center">
          <div
            ref={showcaseBoxRef}
            className="showcase-render-box relative w-full max-w-[420px] aspect-square flex items-center justify-center p-2 rounded-[28px] bg-[#FFFDF8] dark:bg-[#08080C] border-2 border-stone-900/15 dark:border-white/10 overflow-hidden shadow-inner"
          >
            <CompositeArchetypeAvatar
              quadrantCode={quad}
              traits={resolvedTraits}
              variant={activeTab}
              theme={theme}
              showAnimation={true}
              className="w-full h-full max-w-full drop-shadow-xl"
            />
          </div>
          <span className="text-[11px] font-mono text-stone-500 dark:text-slate-400 mt-2 font-bold text-center">
            {t.identityShowcase.vectorCaption}
          </span>
        </div>

        {/* Right Side: Identity Details & Action Buttons */}
        <div className="lg:col-span-5 space-y-4">
          {praiseTagline && (
            <div className="p-3.5 rounded-2xl bg-[#FFFBEB] dark:bg-[#12121C] border-2 border-stone-900 dark:border-[#CCFF00] shadow-[0_2px_0_#1c1917] dark:shadow-none">
              <span className="text-xs font-black text-stone-950 dark:text-[#CCFF00]">
                “{praiseTagline}”
              </span>
            </div>
          )}

          {/* 4 Quantitative Trait Badges */}
          <div className="space-y-2">
            <div className="text-xs font-black text-stone-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-500 dark:text-[#CCFF00]" />
              <span>{t.identityShowcase.traitsTitle}</span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-[#12121C] border border-stone-900/15 dark:border-white/10 space-y-0.5">
                <div className="text-[10px] text-stone-500 dark:text-slate-400 font-bold">
                  {t.identityShowcase.acuityLabel}
                </div>
                <div className="font-mono font-black text-sky-700 dark:text-cyan-300">
                  Tier {resolvedTraits.acuity_tier} · {tierLabels.acuity}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-[#12121C] border border-stone-900/15 dark:border-white/10 space-y-0.5">
                <div className="text-[10px] text-stone-500 dark:text-slate-400 font-bold">
                  {t.identityShowcase.metacogLabel}
                </div>
                <div className="font-mono font-black text-emerald-700 dark:text-[#CCFF00]">
                  Tier {resolvedTraits.metacog_tier} · {tierLabels.metacog}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-[#12121C] border border-stone-900/15 dark:border-white/10 space-y-0.5">
                <div className="text-[10px] text-stone-500 dark:text-slate-400 font-bold">
                  {t.identityShowcase.calibrationLabel}
                </div>
                <div className="font-mono font-black text-amber-700 dark:text-amber-300">
                  Tier {resolvedTraits.calibration_tier} · {tierLabels.calibration}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-[#12121C] border border-stone-900/15 dark:border-white/10 space-y-0.5">
                <div className="text-[10px] text-stone-500 dark:text-slate-400 font-bold">
                  {t.identityShowcase.accuracyLabel}
                </div>
                <div className="font-mono font-black text-rose-700 dark:text-rose-400">
                  Tier {resolvedTraits.accuracy_tier} · {tierLabels.accuracy}
                </div>
              </div>
            </div>
          </div>

          {/* Action Button Row (Read-only export controls; equipping is centralized in Profile) */}
          <div className="pt-2 space-y-2.5">
            {exportError && (
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{exportError}</span>
              </div>
            )}

            {/* Download Buttons */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="identity-export-png"
                onClick={() => handleDownload("png")}
                className="min-h-[44px] py-2.5 px-3 rounded-xl bg-white dark:bg-[#12121C] hover:bg-stone-50 dark:hover:bg-white/10 text-stone-900 dark:text-white font-black text-xs border-2 border-stone-900 dark:border-white/20 shadow-[0_2.5px_0_#1c1917] dark:shadow-none flex items-center justify-center gap-1.5 transition-all cursor-pointer active:translate-y-0.5"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {downloadSuccess === "png"
                    ? t.identityShowcase.downloadedPngBtn
                    : t.identityShowcase.downloadPngBtn}
                </span>
              </button>

              <button
                type="button"
                data-testid="identity-export-svg"
                onClick={() => handleDownload("svg")}
                className="min-h-[44px] py-2.5 px-3 rounded-xl bg-white dark:bg-[#12121C] hover:bg-stone-50 dark:hover:bg-white/10 text-stone-900 dark:text-white font-black text-xs border-2 border-stone-900 dark:border-white/20 shadow-[0_2.5px_0_#1c1917] dark:shadow-none flex items-center justify-center gap-1.5 transition-all cursor-pointer active:translate-y-0.5"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {downloadSuccess === "svg"
                    ? t.identityShowcase.downloadedSvgBtn
                    : t.identityShowcase.downloadSvgBtn}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
