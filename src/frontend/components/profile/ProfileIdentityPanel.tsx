import React, { useMemo, useState } from "react";
import {
  Sparkles,
  Lock,
  Check,
  RotateCcw,
  RefreshCw,
  Compass,
  Layers,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from "lucide-react";
import { useUser } from "../../contexts/UserContext";
import { useLocale } from "../../contexts/LocaleContext";
import { formatMessage } from "../../../i18n";
import { getArchetypeDefinition } from "../../../backend/archetype_matrix";
import type { CognitiveIdentityRecord } from "../../../backend/models";
import type { SubjectPoint } from "../../types/admin";
import { CompositeArchetypeAvatar } from "../avatar/CompositeArchetypeAvatar";
import { UserAvatar } from "../avatar/UserAvatar";
import { normalizeQuadrantCode, parseAvatarTraits } from "../avatar/avatarTraits";

export interface ProfileIdentityPanelProps {
  identities: CognitiveIdentityRecord[];
  sessions: SubjectPoint[];
  equippedIdentityIdOverride?: string | null;
  onSelectIdentity: (sessionId: string | null) => Promise<{ success?: boolean; error?: string } | void>;
  onStartAssessment: () => void;
}

type PendingAction = { status: "idle" } | { status: "updating"; targetId: string | null };

const INITIAL_VISIBLE_IDENTITIES = 5;

const PRIMARY_CTA_CLASS =
  "w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#FBBF24] hover:bg-[#F59E0B] dark:bg-[#CCFF00] dark:hover:brightness-110 text-stone-950 dark:text-[#08080C] text-xs font-black border-2 border-stone-900 dark:border-black shadow-[0_3px_0_#1c1917] dark:shadow-[2px_2px_0px_#FFFFFF] active:translate-y-0.5 active:shadow-none transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-60";

function getOptionCardClass(isSelected: boolean): string {
  return `p-3.5 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 min-w-0 ${
    isSelected
      ? "bg-[#FEF3C7]/70 dark:bg-[#12121C] border-stone-900 dark:border-[#CCFF00] shadow-[0_2px_0_#1c1917] dark:shadow-[2px_2px_0px_#CCFF00]"
      : "bg-[#FFFDF8] dark:bg-[#0E0E16] border-stone-900/20 dark:border-white/15 hover:border-stone-900 dark:hover:border-white/40"
  }`;
}

export const ProfileIdentityPanel: React.FC<ProfileIdentityPanelProps> = ({
  identities,
  sessions,
  equippedIdentityIdOverride,
  onSelectIdentity,
  onStartAssessment,
}) => {
  const { user, equippedIdentity } = useUser();
  const { locale, t } = useLocale();
  const [pendingAction, setPendingAction] = useState<PendingAction>({ status: "idle" });
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const isBusy = pendingAction.status === "updating";
  const isUpdatingTarget = (id: string | null) =>
    pendingAction.status === "updating" && pendingAction.targetId === id;

  // Merge API-derived identities with session-derived fallback so list stays complete
  const resolvedIdentities = useMemo<CognitiveIdentityRecord[]>(() => {
    if (identities.length > 0) return identities;
    return sessions.map((s) => ({
      session_id: s.id,
      quadrant_code: normalizeQuadrantCode(s.quadrant_code),
      traits: parseAvatarTraits(s.metrics ?? s),
      unlocked_at: s.created_at || new Date().toISOString(),
    }));
  }, [identities, sessions]);

  const sessionMap = useMemo(() => {
    const map = new Map<string, SubjectPoint>();
    for (const s of sessions) {
      map.set(s.id, s);
    }
    return map;
  }, [sessions]);

  // Strict unlock condition: equipped_identity_id !== null
  const equippedIdentityId: string | null =
    equippedIdentity?.session_id ??
    (equippedIdentityIdOverride !== undefined
      ? equippedIdentityIdOverride
      : user?.metadata?.equipped_identity_id ?? null);

  const activeEquippedIdentity: CognitiveIdentityRecord | null = useMemo(() => {
    if (equippedIdentityId === null) return null;
    if (equippedIdentity && equippedIdentity.session_id === equippedIdentityId) {
      return equippedIdentity;
    }
    return (
      resolvedIdentities.find((item) => item.session_id === equippedIdentityId) || null
    );
  }, [equippedIdentityId, equippedIdentity, resolvedIdentities]);

  const isBannerUnlocked =
    equippedIdentityId !== null && activeEquippedIdentity !== null;

  const handleSelect = async (sessionId: string | null) => {
    if (isBusy) return;
    setSwitchError(null);
    setPendingAction({ status: "updating", targetId: sessionId });
    try {
      const res = await onSelectIdentity(sessionId);
      if (res && res.success === false) {
        setSwitchError(res.error || t.profile.identitySwitchFailed);
      }
    } catch (err: any) {
      setSwitchError(err?.message || t.profile.identitySwitchFailed);
    } finally {
      setPendingAction({ status: "idle" });
    }
  };

  // Ensure the currently equipped identity is always visible even when collapsed
  const visibleIdentities = useMemo(() => {
    if (showAll || resolvedIdentities.length <= INITIAL_VISIBLE_IDENTITIES) {
      return resolvedIdentities;
    }
    const head = resolvedIdentities.slice(0, INITIAL_VISIBLE_IDENTITIES);
    if (
      equippedIdentityId &&
      !head.some((item) => item.session_id === equippedIdentityId)
    ) {
      const equippedItem = resolvedIdentities.find(
        (item) => item.session_id === equippedIdentityId
      );
      if (equippedItem) {
        return [equippedItem, ...head.slice(0, INITIAL_VISIBLE_IDENTITIES - 1)];
      }
    }
    return head;
  }, [resolvedIdentities, showAll, equippedIdentityId]);

  const activeSession = activeEquippedIdentity
    ? sessionMap.get(activeEquippedIdentity.session_id)
    : undefined;
  const activeDef = activeEquippedIdentity
    ? getArchetypeDefinition(activeEquippedIdentity.quadrant_code, locale)
    : null;

  return (
    <section className="space-y-4 w-full min-w-0">
      {/* 1. Top Privileged Panoramic Banner OR Default Guide Card */}
      {isBannerUnlocked && activeEquippedIdentity && activeDef ? (
        <div
          data-testid="profile-panoramic-banner"
          className="relative w-full rounded-[28px] overflow-hidden border-[2.5px] border-stone-900 dark:border-white/20 shadow-[0_6px_0_#1c1917] dark:shadow-[4px_4px_0px_#CCFF00] bg-white dark:bg-[#0E0E16]"
        >
          {/* Background SVG Wide Banner Canvas (preserveAspectRatio="xMidYMid slice" ensures full bleed) */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-85 dark:opacity-75 overflow-hidden"
          >
            <CompositeArchetypeAvatar
              quadrantCode={activeEquippedIdentity.quadrant_code}
              traits={activeEquippedIdentity.traits}
              variant="banner"
              preserveAspectRatio="xMidYMid slice"
              className="w-full h-full scale-105"
              showAnimation={true}
            />
          </div>

          {/* Foreground Content with Dual-Direction Scrim for WCAG AA contrast on mobile & desktop */}
          <div className="relative z-10 p-5 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-gradient-to-b from-white/95 via-white/90 to-white/75 sm:bg-gradient-to-r sm:from-white/95 sm:via-white/88 sm:to-white/35 dark:from-[#0E0E16]/95 dark:via-[#0E0E16]/90 dark:to-[#0E0E16]/75 sm:dark:from-[#0E0E16]/95 sm:dark:via-[#0E0E16]/88 sm:dark:to-[#0E0E16]/35">
            <div className="space-y-2 max-w-xl min-w-0">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF3C7] dark:bg-[#12121C] border border-stone-900 dark:border-[#CCFF00] text-[11px] font-black text-stone-900 dark:text-[#CCFF00] shadow-sm max-w-full">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t.profile.bannerEquippedBadge}</span>
              </div>

              <h2 className="text-xl sm:text-2xl font-black text-stone-950 dark:text-white flex flex-wrap items-baseline gap-x-2 gap-y-1 min-w-0">
                <span className="break-words">
                  {activeSession?.role_title || activeDef.role_title}
                </span>
                <span className="text-xs font-mono font-bold text-stone-700 dark:text-slate-300 shrink-0">
                  [{activeEquippedIdentity.quadrant_code}]
                </span>
              </h2>

              <p className="text-xs sm:text-sm text-stone-800 dark:text-slate-200 font-bold leading-relaxed break-words">
                “{activeSession?.praise_tagline || activeDef.praise_tagline}”
              </p>

              <div className="inline-flex items-center px-2.5 py-1 rounded-xl bg-white/90 dark:bg-[#12121C]/90 border border-stone-900/20 dark:border-white/20 text-[11px] font-mono font-bold text-stone-800 dark:text-slate-200 max-w-full">
                <span className="truncate">
                  {formatMessage(t.profile.identityTraitSummary, {
                    acuity: activeEquippedIdentity.traits.acuity_tier,
                    metacog: activeEquippedIdentity.traits.metacog_tier,
                    calibration: activeEquippedIdentity.traits.calibration_tier,
                    accuracy: activeEquippedIdentity.traits.accuracy_tier,
                  })}
                </span>
              </div>
            </div>

            <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => handleSelect(null)}
                disabled={isBusy}
                data-testid="banner-unequip-btn"
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/95 dark:bg-[#12121C]/95 hover:bg-amber-50 dark:hover:bg-white/10 border-2 border-stone-900 dark:border-white/25 text-xs font-black text-stone-900 dark:text-white shadow-[0_2px_0_#1c1917] dark:shadow-none active:translate-y-0.5 transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
              >
                {isUpdatingTarget(null) ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5" />
                )}
                <span>{t.profile.bannerUnequipBtn}</span>
              </button>

              <div data-testid="profile-center-avatar" className="shrink-0">
                <UserAvatar
                  user={user}
                  equippedIdentity={activeEquippedIdentity}
                  preset="profile"
                />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          data-testid="profile-banner-guide-card"
          className="w-full rounded-[28px] border-[2.5px] border-dashed border-stone-900/40 dark:border-white/25 bg-gradient-to-br from-[#FFFBEB] via-white to-[#FEF3C7]/60 dark:from-[#0E0E16] dark:via-[#12121C] dark:to-[#0E0E16] p-5 sm:p-7 shadow-[0_4px_0_rgba(28,25,23,0.08)] dark:shadow-none"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0 flex-1">
              <div data-testid="profile-center-avatar" className="shrink-0">
                <UserAvatar
                  user={user}
                  equippedIdentity={null}
                  preset="profile"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-stone-100 dark:bg-white/10 border border-stone-900/20 dark:border-white/20 text-[11px] font-black text-stone-800 dark:text-slate-200 max-w-full">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span className="truncate">{t.profile.bannerLockedBadge}</span>
                </div>

                <h2 className="text-base sm:text-xl font-black text-stone-950 dark:text-white leading-snug break-words">
                  {t.profile.bannerGuideTitle}
                </h2>

                <p className="text-xs sm:text-sm text-stone-700 dark:text-slate-300 font-medium leading-relaxed break-words">
                  {resolvedIdentities.length > 0
                    ? formatMessage(t.profile.bannerGuideDescWithHistory, {
                        count: resolvedIdentities.length,
                      })
                    : t.profile.bannerGuideDescEmpty}
                </p>
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-2 w-full sm:w-auto">
              {resolvedIdentities.length > 0 ? (
                <button
                  type="button"
                  onClick={() => handleSelect(resolvedIdentities[0].session_id)}
                  disabled={isBusy}
                  data-testid="guide-quick-equip-btn"
                  className={PRIMARY_CTA_CLASS}
                >
                  {isUpdatingTarget(resolvedIdentities[0].session_id) ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>{t.profile.bannerQuickEquipLatest}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onStartAssessment}
                  className={PRIMARY_CTA_CLASS}
                >
                  <Compass className="w-4 h-4" />
                  <span>{t.profile.startAssessmentBtn}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. Cognitive Identity & OAuth Avatar Switcher */}
      {resolvedIdentities.length > 0 && (
        <div
          data-testid="identity-switcher-panel"
          className="p-4 sm:p-6 rounded-[24px] bg-white dark:bg-[#0E0E16] border-2 border-stone-900 dark:border-white/20 shadow-[0_4px_0_#1c1917] dark:shadow-[4px_4px_0px_#CCFF00] space-y-4 w-full min-w-0"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b-2 border-stone-900/10 dark:border-white/10 pb-3">
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-stone-900 dark:text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-600 dark:text-[#CCFF00] shrink-0" />
                <span className="truncate">{t.profile.identitySwitcherTitle}</span>
              </h3>
              <p className="text-xs text-stone-600 dark:text-slate-400 font-medium break-words">
                {t.profile.identitySwitcherDesc}
              </p>
            </div>
          </div>

          {switchError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-400 dark:border-rose-500/40 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="break-words">{switchError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {/* Option 0: Original OAuth Avatar */}
            <div
              data-testid="identity-option-oauth"
              className={getOptionCardClass(equippedIdentityId === null)}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <UserAvatar user={user} equippedIdentity={null} preset="card" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-black text-stone-950 dark:text-white truncate">
                    {user?.avatar_url
                      ? t.profile.identityOAuthTitle
                      : t.profile.identityOAuthDefaultTitle}
                  </div>
                  <div className="text-[11px] text-stone-600 dark:text-slate-400 font-medium truncate">
                    {user?.primary_provider} · {user?.display_name}
                  </div>
                </div>
              </div>

              {equippedIdentityId === null ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-100 dark:bg-[#CCFF00]/20 text-emerald-900 dark:text-[#CCFF00] border border-emerald-600/30 dark:border-[#CCFF00]/40 text-[11px] font-black shrink-0">
                  <Check className="w-3 h-3" />
                  <span>{t.profile.identityInUseBadge}</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSelect(null)}
                  disabled={isBusy}
                  aria-pressed={false}
                  className="min-h-[44px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#12121C] hover:bg-amber-50 dark:hover:bg-white/10 border-2 border-stone-900 dark:border-white/25 text-xs font-black text-stone-900 dark:text-white shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {isUpdatingTarget(null)
                    ? t.profile.identityUpdating
                    : t.profile.identityRestoreOAuthBtn}
                </button>
              )}
            </div>

            {/* Options 1..N: Derived Cognitive Identities */}
            {visibleIdentities.map((identity) => {
              const isEquipped = equippedIdentityId === identity.session_id;
              const isPendingThis = isUpdatingTarget(identity.session_id);
              const matchedSession = sessionMap.get(identity.session_id);
              const def = getArchetypeDefinition(identity.quadrant_code, locale);
              const roleTitle = matchedSession?.role_title || def.role_title;
              const dateLabel = identity.unlocked_at
                ? new Date(identity.unlocked_at).toLocaleDateString(locale, {
                    month: "2-digit",
                    day: "2-digit",
                  })
                : "";

              return (
                <div
                  key={identity.session_id}
                  data-testid={`identity-option-${identity.session_id}`}
                  className={getOptionCardClass(isEquipped)}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-11 h-11 rounded-xl overflow-hidden border-2 border-stone-900 dark:border-white/20 bg-white dark:bg-[#08080C] shrink-0">
                      <CompositeArchetypeAvatar
                        quadrantCode={identity.quadrant_code}
                        traits={identity.traits}
                        variant="avatar"
                        showAnimation={false}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-black text-stone-950 dark:text-white truncate">
                          {roleTitle}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-stone-600 dark:text-slate-300 shrink-0">
                          {identity.quadrant_code}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-stone-600 dark:text-slate-400 truncate">
                        {dateLabel ? `${dateLabel} · ` : ""}
                        T{identity.traits.acuity_tier}/T{identity.traits.metacog_tier}/T
                        {identity.traits.calibration_tier}/T{identity.traits.accuracy_tier}
                      </div>
                    </div>
                  </div>

                  {isEquipped ? (
                    <button
                      type="button"
                      onClick={() => handleSelect(null)}
                      disabled={isBusy}
                      aria-pressed={true}
                      className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[#D1FAE5] dark:bg-[#CCFF00] text-stone-950 dark:text-[#08080C] border-2 border-stone-900 dark:border-black text-xs font-black shrink-0 cursor-pointer flex items-center gap-1 disabled:opacity-60"
                    >
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isUpdatingTarget(null)
                          ? t.profile.identityUpdating
                          : t.profile.identityUnequipBtn}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSelect(identity.session_id)}
                      disabled={isBusy}
                      aria-pressed={false}
                      className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[#FBBF24] hover:bg-[#F59E0B] dark:bg-[#12121C] dark:hover:bg-[#CCFF00] dark:hover:text-[#08080C] text-stone-950 dark:text-[#CCFF00] border-2 border-stone-900 dark:border-[#CCFF00] text-xs font-black shrink-0 cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      {isPendingThis
                        ? t.profile.identityUpdating
                        : t.profile.identityEquipBtn}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {resolvedIdentities.length > INITIAL_VISIBLE_IDENTITIES && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setShowAll((prev) => !prev)}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#FFFBEB] dark:bg-[#12121C] border border-stone-900/20 dark:border-white/20 text-xs font-black text-stone-800 dark:text-slate-200 hover:border-stone-900 dark:hover:border-[#CCFF00] flex items-center gap-1.5 cursor-pointer"
              >
                {showAll ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>{t.profile.identityShowLess}</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>
                      {formatMessage(t.profile.identityShowAll, {
                        count: resolvedIdentities.length,
                      })}
                    </span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
