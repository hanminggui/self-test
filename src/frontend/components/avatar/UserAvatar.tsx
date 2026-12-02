import React from "react";
import type { User } from "../../../storage/user";
import type { CognitiveIdentityRecord } from "../../../backend/models";
import { CompositeArchetypeAvatar } from "./CompositeArchetypeAvatar";

export type UserAvatarPreset = "nav" | "sidebar" | "drawer" | "profile" | "card";

const AVATAR_PRESET_STYLES: Record<
  UserAvatarPreset,
  { size: string; shape: string; frame: string; fallback: string }
> = {
  nav: {
    size: "w-6 h-6",
    shape: "rounded-full",
    frame: "ring-1 ring-stone-900/15 dark:ring-white/20 shrink-0",
    fallback:
      "bg-amber-100 dark:bg-indigo-500/30 border border-amber-500/30 dark:border-indigo-400/30 text-amber-900 dark:text-indigo-300 text-xs font-bold shrink-0",
  },
  sidebar: {
    size: "w-8 h-8",
    shape: "rounded-xl",
    frame:
      "border-2 border-stone-900 dark:border-white/20 shadow-[0_1.5px_0_#1c1917] dark:shadow-none shrink-0",
    fallback:
      "bg-[#FBBF24] dark:bg-[#CCFF00] border-2 border-stone-900 dark:border-black text-stone-950 dark:text-[#08080C] text-xs font-black shrink-0 shadow-[0_1.5px_0_#1c1917] dark:shadow-none",
  },
  drawer: {
    size: "w-11 h-11",
    shape: "rounded-2xl",
    frame:
      "border-2 border-stone-900 dark:border-white/20 shadow-[0_2px_0_#1c1917] dark:shadow-none shrink-0",
    fallback:
      "bg-[#FBBF24] dark:bg-[#CCFF00] border-2 border-stone-900 dark:border-black text-stone-950 dark:text-[#08080C] text-sm font-black shrink-0 shadow-[0_2px_0_#1c1917] dark:shadow-none",
  },
  card: {
    size: "w-11 h-11",
    shape: "rounded-xl",
    frame: "border-2 border-stone-900 dark:border-white/20 shrink-0",
    fallback:
      "bg-[#FBBF24] dark:bg-[#CCFF00] border-2 border-stone-900 dark:border-black text-stone-950 dark:text-[#08080C] text-sm font-black shrink-0",
  },
  profile: {
    size: "w-14 h-14 sm:w-16 sm:h-16",
    shape: "rounded-2xl",
    frame:
      "border-2 border-stone-900 dark:border-[#CCFF00] shadow-[0_3px_0_#1c1917] dark:shadow-none shrink-0",
    fallback:
      "bg-[#FBBF24] dark:bg-[#CCFF00] border-2 border-stone-900 dark:border-black text-stone-950 dark:text-[#08080C] text-xl font-black shrink-0 shadow-[0_3px_0_#1c1917] dark:shadow-none",
  },
};

export interface UserAvatarProps {
  user?: Pick<User, "display_name" | "avatar_url"> | null;
  equippedIdentity?: Pick<CognitiveIdentityRecord, "quadrant_code" | "traits"> | null;
  preset?: UserAvatarPreset;
  showAnimation?: boolean;
}

/**
 * Unified user avatar renderer across navigation surfaces and profile headers.
 * Prioritizes equipped Cognitive Identity pure-vector SVG, and falls back
 * non-destructively to the user's original OAuth avatar URL or initial placeholder.
 */
export const UserAvatar: React.FC<UserAvatarProps> = ({
  user,
  equippedIdentity,
  preset = "sidebar",
  showAnimation = false,
}) => {
  const styles = AVATAR_PRESET_STYLES[preset];
  const displayName = user?.display_name || "Explorer";
  const initial = displayName.trim().charAt(0).toUpperCase() || "U";

  if (equippedIdentity) {
    return (
      <div
        data-avatar-mode="identity"
        data-quadrant-code={equippedIdentity.quadrant_code}
        className={`${styles.size} ${styles.shape} overflow-hidden flex items-center justify-center bg-white dark:bg-[#08080C] ${styles.frame}`}
      >
        <CompositeArchetypeAvatar
          quadrantCode={equippedIdentity.quadrant_code}
          traits={equippedIdentity.traits}
          variant="avatar"
          showAnimation={showAnimation}
          title={displayName}
          className="w-full h-full"
        />
      </div>
    );
  }

  if (user?.avatar_url) {
    return (
      <img
        src={user.avatar_url}
        alt={displayName}
        data-avatar-mode="oauth"
        className={`${styles.size} ${styles.shape} object-cover ${styles.frame}`}
      />
    );
  }

  return (
    <div
      data-avatar-mode="fallback"
      aria-label={displayName}
      className={`${styles.size} ${styles.shape} flex items-center justify-center ${styles.fallback}`}
    >
      {initial}
    </div>
  );
};
