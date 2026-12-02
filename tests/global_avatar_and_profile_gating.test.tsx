import React from "react";
import { afterEach, describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { LocaleProvider } from "../src/frontend/contexts/LocaleContext";
import { UserContext, type UserContextType } from "../src/frontend/contexts/UserContext";
import { UserNav } from "../src/frontend/components/auth/UserNav";
import { MobileNavDrawer } from "../src/frontend/components/layout/MobileNavDrawer";
import { AppLayout } from "../src/frontend/components/layout/AppLayout";
import { ProfileIdentityPanel } from "../src/frontend/components/profile/ProfileIdentityPanel";
import {
  getIdentityVisualSignature,
  mergeDuplicateIdentities,
} from "../src/frontend/components/avatar/avatarTraits";
import { setGlobalLocale, t, type SupportedLocale } from "../src/i18n";
import appDefault, { userManager } from "../src/backend/server";
import { createAuthToken } from "../src/backend/auth/jwt";
import { MetacognitiveAction } from "../src/backend/models";
import type { User } from "../src/storage/user";
import type { CognitiveIdentityRecord } from "../src/backend/models";
import type { SubjectPoint } from "../src/frontend/types/admin";

const baseUser: User = {
  id: "user-test-1",
  email: "alice@example.com",
  display_name: "Alice Explorer",
  avatar_url: "https://example.com/oauth-alice.png",
  primary_provider: "github",
  created_at: "2026-11-28T00:00:00.000Z",
  updated_at: "2026-11-28T00:00:00.000Z",
  metadata: {
    equipped_identity_id: null,
  },
};

const equippedRecord: CognitiveIdentityRecord = {
  session_id: "sess-equipped-001",
  quadrant_code: "Q2-EVO",
  traits: {
    acuity_tier: 3,
    metacog_tier: 2,
    calibration_tier: 3,
    accuracy_tier: 2,
  },
  unlocked_at: "2026-11-28T01:00:00.000Z",
};

function makeUserContextValue(overrides: Partial<UserContextType> = {}): UserContextType {
  return {
    user: baseUser,
    equippedIdentity: null,
    loading: false,
    enabledProviders: { github: true, linuxdo: true, google: true },
    hasAnyProvider: true,
    login: () => {},
    devLogin: async () => {},
    logout: async () => {},
    openAuthModal: () => {},
    closeAuthModal: () => {},
    isAuthModalOpen: false,
    refreshUser: async () => {},
    refreshProviders: async () => {},
    equipIdentity: async () => ({
      success: true,
      equipped_identity_id: null,
      equipped_identity: null,
    }),
    sessionSyncVersion: 0,
    notifySessionChanged: () => {},
    ...overrides,
  };
}

function renderWithUser(
  ui: React.ReactElement,
  ctxOverrides: Partial<UserContextType> = {},
  locale: SupportedLocale = "zh-CN"
) {
  return renderToStaticMarkup(
    <LocaleProvider initialLocale={locale}>
      <UserContext.Provider value={makeUserContextValue(ctxOverrides)}>
        {ui}
      </UserContext.Provider>
    </LocaleProvider>
  );
}

describe("Global Avatar Switching & Profile (/me) Panoramic Banner Gating", () => {
  afterEach(() => {
    setGlobalLocale("zh-CN");
  });
  describe("1. Global Navigation Surfaces (UserNav, AppLayout, MobileNavDrawer)", () => {
    test("renders CompositeArchetypeAvatar when equippedIdentity exists across UserNav, MobileNavDrawer, and AppLayout", () => {
      const equippedUser: User = {
        ...baseUser,
        metadata: { equipped_identity_id: equippedRecord.session_id },
      };

      const userNavHtml = renderWithUser(<UserNav />, {
        user: equippedUser,
        equippedIdentity: equippedRecord,
      });
      expect(userNavHtml).toContain("composite-avatar-engine");
      expect(userNavHtml).toContain('data-archetype="Q2-EVO"');
      expect(userNavHtml).toContain('data-tier-acuity="3"');
      expect(userNavHtml).not.toContain("https://example.com/oauth-alice.png");

      const mobileDrawerHtml = renderWithUser(
        <MobileNavDrawer isOpen={true} onClose={() => {}} onNavigate={() => {}} />,
        {
          user: equippedUser,
          equippedIdentity: equippedRecord,
        }
      );
      expect(mobileDrawerHtml).toContain("composite-avatar-engine");
      expect(mobileDrawerHtml).toContain('data-archetype="Q2-EVO"');
      expect(mobileDrawerHtml).not.toContain("https://example.com/oauth-alice.png");

      const appLayoutHtml = renderWithUser(
        <AppLayout currentPath="/history" onNavigate={() => {}}>
          <div>content</div>
        </AppLayout>,
        {
          user: equippedUser,
          equippedIdentity: equippedRecord,
        }
      );
      expect(appLayoutHtml).toContain("composite-avatar-engine");
      expect(appLayoutHtml).toContain('data-archetype="Q2-EVO"');
      expect(appLayoutHtml).not.toContain("https://example.com/oauth-alice.png");
    });

    test("falls back immediately to original OAuth avatar_url or initial placeholder when equippedIdentity is null", () => {
      const userNavOAuth = renderWithUser(<UserNav />, {
        user: baseUser,
        equippedIdentity: null,
      });
      expect(userNavOAuth).toContain("https://example.com/oauth-alice.png");
      expect(userNavOAuth).not.toContain("composite-avatar-engine");

      const mobileDrawerOAuth = renderWithUser(
        <MobileNavDrawer isOpen={true} onClose={() => {}} onNavigate={() => {}} />,
        {
          user: baseUser,
          equippedIdentity: null,
        }
      );
      expect(mobileDrawerOAuth).toContain("https://example.com/oauth-alice.png");
      expect(mobileDrawerOAuth).not.toContain("composite-avatar-engine");

      const appLayoutOAuth = renderWithUser(
        <AppLayout currentPath="/history" onNavigate={() => {}}>
          <div>content</div>
        </AppLayout>,
        {
          user: baseUser,
          equippedIdentity: null,
        }
      );
      expect(appLayoutOAuth).toContain("https://example.com/oauth-alice.png");
      expect(appLayoutOAuth).not.toContain("composite-avatar-engine");

      // Fallback when OAuth avatar_url is also null
      const noAvatarUser: User = { ...baseUser, avatar_url: null };
      const userNavInitial = renderWithUser(<UserNav />, {
        user: noAvatarUser,
        equippedIdentity: null,
      });
      expect(userNavInitial).not.toContain("composite-avatar-engine");
      expect(userNavInitial).not.toContain("<img");
      expect(userNavInitial).toContain(">A<");
    });
  });

  describe("2. Personal Center (/me) Panoramic Banner Gating & Identity Switcher", () => {
    const sampleIdentities: CognitiveIdentityRecord[] = [
      {
        session_id: "sess-equipped-001",
        quadrant_code: "Q2-EVO",
        traits: { acuity_tier: 3, metacog_tier: 2, calibration_tier: 3, accuracy_tier: 2 },
        unlocked_at: "2026-11-28T01:00:00.000Z",
      },
      {
        session_id: "sess-second-002",
        quadrant_code: "Q1-CAL",
        traits: { acuity_tier: 3, metacog_tier: 3, calibration_tier: 3, accuracy_tier: 3 },
        unlocked_at: "2026-11-27T01:00:00.000Z",
      },
    ];

    const sampleSessions = [
      {
        id: "sess-equipped-001",
        name: "Alice",
        quadrant_code: "Q2-EVO",
        role_title: "灵窍天开",
        praise_tagline: "化误为悟 · 动态精进",
        created_at: "2026-11-28T01:00:00.000Z",
      },
      {
        id: "sess-second-002",
        name: "Alice",
        quadrant_code: "Q1-CAL",
        role_title: "人形外挂",
        praise_tagline: "知行合一 · 洞若观火",
        created_at: "2026-11-27T01:00:00.000Z",
      },
    ] as unknown as SubjectPoint[];

    test("locks dynamic panoramic banner and shows bilingual guide card when equipped_identity_id is null even with history", () => {
      setGlobalLocale("zh-CN");
      const htmlZh = renderWithUser(
        <ProfileIdentityPanel
          identities={sampleIdentities}
          sessions={sampleSessions}
          onSelectIdentity={async () => {}}
          onStartAssessment={() => {}}
        />,
        {
          user: baseUser,
          equippedIdentity: null,
        }
      );

      expect(htmlZh).not.toContain('data-testid="profile-panoramic-banner"');
      expect(htmlZh).not.toContain('data-testid="banner-unequip-btn"');
      expect(htmlZh).not.toContain('data-testid="guide-quick-equip-btn"');
      expect(htmlZh).toContain('data-testid="profile-banner-guide-card"');
      expect(htmlZh).toContain('data-testid="profile-center-avatar"');
      expect(htmlZh).toContain('data-avatar-mode="oauth"');
      expect(htmlZh).toContain("https://example.com/oauth-alice.png");
      expect(htmlZh).toContain(t("zh-CN").profile.bannerGuideTitle);
      expect(htmlZh).toContain('data-testid="identity-switcher-panel"');
      expect(htmlZh).toContain('data-testid="identity-option-oauth"');
      expect(htmlZh).toContain('data-testid="identity-option-sess-equipped-001"');
      expect(htmlZh).toContain('data-testid="identity-option-sess-second-002"');
    });

    test("unlocks panoramic banner and renders CompositeArchetypeAvatar when equipped_identity_id !== null", () => {
      setGlobalLocale("zh-CN");
      const equippedUser: User = {
        ...baseUser,
        metadata: { equipped_identity_id: equippedRecord.session_id },
      };

      const html = renderWithUser(
        <ProfileIdentityPanel
          identities={sampleIdentities}
          sessions={sampleSessions}
          onSelectIdentity={async () => {}}
          onStartAssessment={() => {}}
        />,
        {
          user: equippedUser,
          equippedIdentity: equippedRecord,
        }
      );

      expect(html).toContain('data-testid="profile-panoramic-banner"');
      expect(html).not.toContain('data-testid="banner-unequip-btn"');
      expect(html).not.toContain('data-testid="guide-quick-equip-btn"');
      expect(html).not.toContain('data-testid="profile-banner-guide-card"');
      expect(html).toContain('data-testid="identity-switcher-panel"');
      expect(html).toContain('data-variant="banner"');
      expect(html).toContain('preserveAspectRatio="xMidYMid slice"');
      expect(html).toContain('data-archetype="Q2-EVO"');
      expect(html).toContain('data-testid="profile-center-avatar"');
      expect(html).toContain('data-avatar-mode="identity"');
      expect(html).toContain(t("zh-CN").profile.bannerEquippedBadge);
    });

    test("renders completely in English with zero CJK leaks in en-US locale for both locked and unlocked banner states", () => {
      setGlobalLocale("en-US");
      const enProfile = t("en-US").profile;

      const lockedEn = renderWithUser(
        <ProfileIdentityPanel
          identities={sampleIdentities}
          sessions={[]}
          onSelectIdentity={async () => {}}
          onStartAssessment={() => {}}
        />,
        {
          user: baseUser,
          equippedIdentity: null,
        },
        "en-US"
      );
      expect(lockedEn).toContain('data-testid="profile-banner-guide-card"');
      expect(lockedEn).toContain(enProfile.bannerGuideTitle);
      expect(lockedEn).toContain(enProfile.identitySwitcherTitle.replace("&", "&amp;"));
      expect(lockedEn).not.toMatch(/[\u4e00-\u9fff]/);

      const equippedUser: User = {
        ...baseUser,
        metadata: { equipped_identity_id: equippedRecord.session_id },
      };
      const unlockedEn = renderWithUser(
        <ProfileIdentityPanel
          identities={sampleIdentities}
          sessions={[]}
          onSelectIdentity={async () => {}}
          onStartAssessment={() => {}}
        />,
        {
          user: equippedUser,
          equippedIdentity: equippedRecord,
        },
        "en-US"
      );
      expect(unlockedEn).toContain('data-testid="profile-panoramic-banner"');
      expect(unlockedEn).toContain(enProfile.bannerEquippedBadge);
      expect(unlockedEn).toContain("The Mystic Alchemist");
      expect(unlockedEn).not.toMatch(/[\u4e00-\u9fff]/);
    });

    test("safely keeps banner locked for empty history or dangling equipped_identity_id", () => {
      const emptyHtml = renderWithUser(
        <ProfileIdentityPanel
          identities={[]}
          sessions={[]}
          onSelectIdentity={async () => {}}
          onStartAssessment={() => {}}
        />,
        {
          user: baseUser,
          equippedIdentity: null,
        },
        "en-US"
      );
      expect(emptyHtml).toContain('data-testid="profile-banner-guide-card"');
      expect(emptyHtml).not.toContain('data-testid="profile-panoramic-banner"');
      expect(emptyHtml).not.toContain('data-testid="identity-switcher-panel"');
      expect(emptyHtml).toContain(t("en-US").profile.startAssessmentBtn);
      expect(emptyHtml).not.toMatch(/[\u4e00-\u9fff]/);

      const danglingHtml = renderWithUser(
        <ProfileIdentityPanel
          identities={sampleIdentities}
          sessions={sampleSessions}
          equippedIdentityIdOverride="non-existent-session"
          onSelectIdentity={async () => {}}
          onStartAssessment={() => {}}
        />,
        {
          user: { ...baseUser, metadata: { equipped_identity_id: "non-existent-session" } },
          equippedIdentity: null,
        }
      );
      expect(danglingHtml).toContain('data-testid="profile-banner-guide-card"');
      expect(danglingHtml).not.toContain('data-testid="profile-panoramic-banner"');
    });
  });

  describe("3. End-to-End Equip, Switch & OAuth Restore Persistence Flow", () => {
    const fetchApp = (path: string, options?: RequestInit) =>
      appDefault.fetch(new Request(`http://localhost${path}`, options));

    test("persists equipping, switching across completed sessions, and restoring OAuth avatar without modifying avatar_url", async () => {
      const uid = crypto.randomUUID();
      const oauthAvatar = `https://example.com/oauth-${uid}.png`;
      const createdUser = await userManager.upsertUser({
        primary_provider: "github",
        provider_id: `gh-banner-${uid}`,
        email: `banner-${uid}@example.com`,
        display_name: "Banner Tester",
        avatar_url: oauthAvatar,
        metadata: {},
      });
      const token = await createAuthToken(createdUser);

      // Complete 2 sessions for this user
      const completeSession = async (choice: "A" | "B") => {
        const startRes = await fetchApp("/api/sessions/start", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ subject_name: "Banner Tester", total_trials: 1, warmup_trials: 0 }),
        });
        const { session_id } = await startRes.json();
        await fetchApp(`/api/sessions/${session_id}/phase1`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ choice }),
        });
        await fetchApp(`/api/sessions/${session_id}/phase2`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: MetacognitiveAction.HIGH_BET, confidence_level: 0.9 }),
        });
        return session_id as string;
      };

      const s1 = await completeSession("A");
      const s2 = await completeSession("B");

      // Initial state: user has history, but equipped_identity_id is null -> Banner locked
      const initialAssets = await (
        await fetchApp("/api/me/assets", { headers: { Authorization: `Bearer ${token}` } })
      ).json();
      expect(initialAssets.equipped_identity_id).toBeNull();
      expect(initialAssets.identities.length).toBe(2);

      // Equip s1 -> Banner unlocks & global surfaces render CompositeArchetypeAvatar
      const equipS1 = await (
        await fetchApp("/api/me/identity/equip", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ session_id: s1 }),
        })
      ).json();
      expect(equipS1.success).toBe(true);
      expect(equipS1.equipped_identity_id).toBe(s1);
      expect(equipS1.equipped_identity.session_id).toBe(s1);

      // Switch to s2 -> persists across /api/auth/me
      await fetchApp("/api/me/identity/equip", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ session_id: s2 }),
      });
      const meAfterSwitch = await (
        await fetchApp("/api/auth/me", { headers: { Authorization: `Bearer ${token}` } })
      ).json();
      expect(meAfterSwitch.equipped_identity?.session_id).toBe(s2);
      expect(meAfterSwitch.user.avatar_url).toBe(oauthAvatar);

      // Render UserNav and ProfileIdentityPanel with resolved /api/auth/me payload
      const equippedNavHtml = renderWithUser(<UserNav />, {
        user: meAfterSwitch.user,
        equippedIdentity: meAfterSwitch.equipped_identity,
      });
      expect(equippedNavHtml).toContain('data-avatar-mode="identity"');
      expect(equippedNavHtml).not.toContain(oauthAvatar);

      const equippedPanelHtml = renderWithUser(
        <ProfileIdentityPanel
          identities={initialAssets.identities}
          sessions={[]}
          onSelectIdentity={async () => {}}
          onStartAssessment={() => {}}
        />,
        { user: meAfterSwitch.user, equippedIdentity: meAfterSwitch.equipped_identity }
      );
      expect(equippedPanelHtml).toContain('data-testid="profile-panoramic-banner"');
      expect(equippedPanelHtml).toContain('data-avatar-mode="identity"');
      // Option 0 in the switcher still previews the preserved OAuth avatar for one-click restore
      expect(equippedPanelHtml).toContain('data-testid="identity-option-oauth"');
      expect(equippedPanelHtml).toContain(oauthAvatar);

      // Unequip (restore OAuth) -> Banner locks back & OAuth avatar immediately restored
      const unequipRes = await (
        await fetchApp("/api/me/identity/equip", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ session_id: null }),
        })
      ).json();
      expect(unequipRes.equipped_identity_id).toBeNull();
      expect(unequipRes.equipped_identity).toBeNull();

      const meAfterUnequip = await (
        await fetchApp("/api/auth/me", { headers: { Authorization: `Bearer ${token}` } })
      ).json();
      expect(meAfterUnequip.equipped_identity).toBeNull();
      expect(meAfterUnequip.user.avatar_url).toBe(oauthAvatar);

      const unequippedHtml = renderWithUser(
        <>
          <UserNav />
          <ProfileIdentityPanel
            identities={initialAssets.identities}
            sessions={[]}
            onSelectIdentity={async () => {}}
            onStartAssessment={() => {}}
          />
        </>,
        { user: meAfterUnequip.user, equippedIdentity: null }
      );
      expect(unequippedHtml).toContain('data-testid="profile-banner-guide-card"');
      expect(unequippedHtml).not.toContain('data-testid="profile-panoramic-banner"');
      expect(unequippedHtml).not.toContain('data-testid="banner-unequip-btn"');
      expect(unequippedHtml).not.toContain('data-testid="guide-quick-equip-btn"');
      expect(unequippedHtml).toContain(oauthAvatar);
    });
  });

  describe("4. Visual-Signature Deduplication in Profile Identity Switcher", () => {
    const identicalApexTraits = {
      acuity_tier: 3 as const,
      metacog_tier: 3 as const,
      calibration_tier: 3 as const,
      accuracy_tier: 3 as const,
    };
    const adeptTraits = {
      acuity_tier: 2 as const,
      metacog_tier: 2 as const,
      calibration_tier: 2 as const,
      accuracy_tier: 2 as const,
    };

    const duplicatedIdentities: CognitiveIdentityRecord[] = [
      {
        session_id: "sess-q1-newest",
        quadrant_code: "Q1-CAL",
        traits: identicalApexTraits,
        unlocked_at: "2026-11-30T05:00:00.000Z",
      },
      {
        session_id: "sess-q1-mid",
        quadrant_code: "Q1-CAL",
        traits: identicalApexTraits,
        unlocked_at: "2026-11-29T05:00:00.000Z",
      },
      {
        session_id: "sess-q1-diff-tier",
        quadrant_code: "Q1-CAL",
        traits: adeptTraits,
        unlocked_at: "2026-11-28T05:00:00.000Z",
      },
      {
        session_id: "sess-q1-oldest",
        quadrant_code: "Q1-CAL",
        traits: identicalApexTraits,
        unlocked_at: "2026-11-27T05:00:00.000Z",
      },
    ];

    test("mergeDuplicateIdentities merges visually identical profiles while keeping differing tier variants separate", () => {
      expect(getIdentityVisualSignature("Q1-CAL", identicalApexTraits)).toBe("Q1-CAL:T3-T3-T3-T3");
      expect(getIdentityVisualSignature("Q1-CAL", adeptTraits)).toBe("Q1-CAL:T2-T2-T2-T2");

      // Duplicate session_ids in input must not inflate count
      const merged = mergeDuplicateIdentities([
        ...duplicatedIdentities,
        duplicatedIdentities[0],
      ]);

      expect(merged.length).toBe(2);
      expect(merged[0].signature).toBe("Q1-CAL:T3-T3-T3-T3");
      expect(merged[0].count).toBe(3);
      expect(merged[0].session_ids).toEqual([
        "sess-q1-newest",
        "sess-q1-mid",
        "sess-q1-oldest",
      ]);
      expect(merged[0].representative.session_id).toBe("sess-q1-newest");
      expect(merged[0].latest_unlocked_at).toBe("2026-11-30T05:00:00.000Z");

      expect(merged[1].signature).toBe("Q1-CAL:T2-T2-T2-T2");
      expect(merged[1].count).toBe(1);
      expect(merged[1].session_ids).toEqual(["sess-q1-diff-tier"]);

      // When equippedSessionId points to an older session in the group, representative follows it
      const mergedWithEquippedOld = mergeDuplicateIdentities(
        duplicatedIdentities,
        "sess-q1-oldest"
      );
      expect(mergedWithEquippedOld[0].representative.session_id).toBe("sess-q1-oldest");
      expect(mergedWithEquippedOld[0].count).toBe(3);
      expect(mergedWithEquippedOld[0].latest_unlocked_at).toBe("2026-11-30T05:00:00.000Z");
    });

    test("ProfileIdentityPanel renders merged ×N badge, keeps separate tiers distinct, and treats equipped older session as active", () => {
      const equippedOlder = duplicatedIdentities[3];
      const equippedUser: User = {
        ...baseUser,
        metadata: { equipped_identity_id: equippedOlder.session_id },
      };

      const htmlZh = renderWithUser(
        <ProfileIdentityPanel
          identities={duplicatedIdentities}
          sessions={[]}
          onSelectIdentity={async () => {}}
          onStartAssessment={() => {}}
        />,
        {
          user: equippedUser,
          equippedIdentity: equippedOlder,
        },
        "zh-CN"
      );

      // 4 underlying sessions -> 2 deduplicated cards (3 identical merged + 1 distinct tier)
      expect(htmlZh).toContain('data-testid="profile-panoramic-banner"');
      expect(htmlZh).toContain('data-testid="identity-option-sess-q1-oldest"');
      expect(htmlZh).toContain('data-identity-count="3"');
      expect(htmlZh).toContain('data-testid="identity-count-badge-sess-q1-oldest"');
      expect(htmlZh).toContain("×3");
      expect(htmlZh).toContain('aria-pressed="true"');
      expect(htmlZh).not.toContain('data-testid="identity-option-sess-q1-newest"');
      expect(htmlZh).not.toContain('data-testid="identity-option-sess-q1-mid"');

      // Different tier variant stays distinct with count=1 and no ×1 badge
      expect(htmlZh).toContain('data-testid="identity-option-sess-q1-diff-tier"');
      expect(htmlZh).toContain('data-identity-count="1"');
      expect(htmlZh).not.toContain('data-testid="identity-count-badge-sess-q1-diff-tier"');

      // en-US render must have zero CJK characters even with merged ×3 badge
      const htmlEn = renderWithUser(
        <ProfileIdentityPanel
          identities={duplicatedIdentities}
          sessions={[]}
          onSelectIdentity={async () => {}}
          onStartAssessment={() => {}}
        />,
        {
          user: equippedUser,
          equippedIdentity: equippedOlder,
        },
        "en-US"
      );
      expect(htmlEn).toContain("×3");
      expect(htmlEn).not.toMatch(/[\u4e00-\u9fff]/);
    });
  });
});
