import { describe, test, expect, beforeEach } from "bun:test";
import appDefault, { userManager, sessionManager } from "../src/backend/server";
import { createAuthToken } from "../src/backend/auth/jwt";
import { User } from "../src/storage/user";
import { MetacognitiveAction } from "../src/backend/models";

const fetchApp = (path: string, options?: RequestInit) => {
  const req = new Request(`http://localhost${path}`, options);
  return appDefault.fetch(req);
};

async function completeTestSession(
  token?: string,
  subjectName: string = "Identity Explorer"
): Promise<string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const startRes = await fetchApp("/api/sessions/start", {
    method: "POST",
    headers,
    body: JSON.stringify({
      subject_name: subjectName,
      total_trials: 2,
      warmup_trials: 1,
    }),
  });
  expect(startRes.status).toBe(200);
  const startData = await startRes.json();
  const sessionId = startData.session_id;

  for (let t = 0; t < 2; t++) {
    const p1 = await fetchApp(`/api/sessions/${sessionId}/phase1`, {
      method: "POST",
      headers,
      body: JSON.stringify({ choice: "A" }),
    });
    expect(p1.status).toBe(200);

    const p2 = await fetchApp(`/api/sessions/${sessionId}/phase2`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: MetacognitiveAction.HIGH_BET,
        confidence_level: 0.9,
      }),
    });
    expect(p2.status).toBe(200);
  }

  return sessionId;
}

describe("Derived Cognitive Identity & Non-Destructive Equip API", () => {
  let userA: User;
  let userB: User;
  let tokenA: string;
  let tokenB: string;
  const aliceOAuthAvatar = "https://avatars.example.com/alice-oauth.png";
  const bobOAuthAvatar = "https://avatars.example.com/bob-oauth.png";

  beforeEach(async () => {
    const uidA = crypto.randomUUID();
    const uidB = crypto.randomUUID();
    userA = await userManager.upsertUser({
      primary_provider: "github",
      provider_id: `gh-equip-a-${uidA}`,
      email: `equip-a-${uidA}@example.com`,
      display_name: "Alice Sovereign",
      avatar_url: aliceOAuthAvatar,
    });

    userB = await userManager.upsertUser({
      primary_provider: "linuxdo",
      provider_id: `ld-equip-b-${uidB}`,
      email: `equip-b-${uidB}@example.com`,
      display_name: "Bob Pioneer",
      avatar_url: bobOAuthAvatar,
    });

    tokenA = await createAuthToken(userA);
    tokenB = await createAuthToken(userB);
  });

  test("claiming a guest session automatically derives a CognitiveIdentityRecord in GET /api/me/assets", async () => {
    const guestSessionId = await completeTestSession(undefined, "Guest Seeker");

    const claimRes = await fetchApp("/api/sessions/claim", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ session_id: guestSessionId }),
    });
    expect(claimRes.status).toBe(200);

    const assetsRes = await fetchApp("/api/me/assets", {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(assetsRes.status).toBe(200);
    const data = await assetsRes.json();

    // Preserves 8 archetype codex
    expect(Array.isArray(data.assets)).toBe(true);
    expect(data.assets.length).toBe(8);
    expect(data.unlocked_count).toBe(1);

    // Derives immutable CognitiveIdentityRecord list and defaults equipped_identity_id to null
    expect(data.equipped_identity_id).toBeNull();
    expect(Array.isArray(data.identities)).toBe(true);
    expect(data.identities.length).toBe(1);

    const identity = data.identities[0];
    expect(identity.session_id).toBe(guestSessionId);
    expect(identity.quadrant_code).toMatch(/^Q[1-8]-[A-Z]{3}$/);
    expect(typeof identity.unlocked_at).toBe("string");
    expect([1, 2, 3]).toContain(identity.traits.acuity_tier);
    expect([1, 2, 3]).toContain(identity.traits.metacog_tier);
    expect([1, 2, 3]).toContain(identity.traits.calibration_tier);
    expect([1, 2, 3]).toContain(identity.traits.accuracy_tier);

    // Confirm user metadata does not duplicate full assessment records
    const dbUser = await userManager.getUserById(userA.id);
    expect(dbUser?.avatar_url).toBe(aliceOAuthAvatar);
    expect(dbUser?.metadata?.identities).toBeUndefined();
  });

  test("POST /api/me/identity/equip enforces authentication, input validation, existence (404), and ownership (403)", async () => {
    // 1. Unauthenticated -> 401
    const unauthRes = await fetchApp("/api/me/identity/equip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: "sess_any" }),
    });
    expect(unauthRes.status).toBe(401);

    // 2. Invalid payload (missing or empty session_id) -> 400
    const missingBodyRes = await fetchApp("/api/me/identity/equip", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({}),
    });
    expect(missingBodyRes.status).toBe(400);

    const emptyIdRes = await fetchApp("/api/me/identity/equip", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ session_id: "   " }),
    });
    expect(emptyIdRes.status).toBe(400);

    // 3. Non-existent session_id -> 404
    const notFoundRes = await fetchApp("/api/me/identity/equip", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ session_id: "sess_does_not_exist" }),
    });
    expect(notFoundRes.status).toBe(404);

    // 4. Another user's session_id -> 403 Forbidden
    const aliceSessionId = await completeTestSession(tokenA, "Alice Run");
    const crossUserRes = await fetchApp("/api/me/identity/equip", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({ session_id: aliceSessionId }),
    });
    expect(crossUserRes.status).toBe(403);

    // 5. Unclaimed guest session -> 403 Forbidden
    const unclaimedGuestSessionId = await completeTestSession(undefined, "Unclaimed Guest");
    const unclaimedRes = await fetchApp("/api/me/identity/equip", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({ session_id: unclaimedGuestSessionId }),
    });
    expect(unclaimedRes.status).toBe(403);

    // Verify neither user's equipped state or avatar_url was altered
    const dbBob = await userManager.getUserById(userB.id);
    expect(dbBob?.metadata?.equipped_identity_id).toBeUndefined();
    expect(dbBob?.avatar_url).toBe(bobOAuthAvatar);
  });

  test("equipping, switching, re-logging in, and unequipping remain idempotent and never overwrite users.avatar_url", async () => {
    // Unauthenticated /api/auth/me returns null user and null equipped_identity
    const guestMeRes = await fetchApp("/api/auth/me");
    expect(guestMeRes.status).toBe(200);
    const guestMeData = await guestMeRes.json();
    expect(guestMeData.user).toBeNull();
    expect(guestMeData.equipped_identity).toBeNull();

    // User A completes two sessions
    const session1 = await completeTestSession(tokenA, "Alice Session 1");
    const session2 = await completeTestSession(tokenA, "Alice Session 2");

    // Before equipping, /api/auth/me and /api/me/profile return equipped_identity: null
    const initialMeRes = await fetchApp("/api/auth/me", {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(initialMeRes.status).toBe(200);
    const initialMe = await initialMeRes.json();
    expect(initialMe.equipped_identity).toBeNull();
    expect(initialMe.user.avatar_url).toBe(aliceOAuthAvatar);

    const initialProfileRes = await fetchApp("/api/me/profile", {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(initialProfileRes.status).toBe(200);
    const initialProfile = await initialProfileRes.json();
    expect(initialProfile.equipped_identity).toBeNull();
    expect(initialProfile.user.avatar_url).toBe(aliceOAuthAvatar);

    // Equip session1 (and verify idempotent second call)
    for (let attempt = 0; attempt < 2; attempt++) {
      const equipRes = await fetchApp("/api/me/identity/equip", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenA}`,
        },
        body: JSON.stringify({ session_id: session1 }),
      });
      expect(equipRes.status).toBe(200);
      const equipData = await equipRes.json();
      expect(equipData.success).toBe(true);
      expect(equipData.equipped_identity_id).toBe(session1);
      expect(equipData.equipped_identity.session_id).toBe(session1);
      expect(equipData.equipped_identity.quadrant_code).toMatch(/^Q[1-8]-[A-Z]{3}$/);
      expect([1, 2, 3]).toContain(equipData.equipped_identity.traits.acuity_tier);
      expect([1, 2, 3]).toContain(equipData.equipped_identity.traits.metacog_tier);
      expect([1, 2, 3]).toContain(equipData.equipped_identity.traits.calibration_tier);
      expect([1, 2, 3]).toContain(equipData.equipped_identity.traits.accuracy_tier);
    }

    // Verify /api/auth/me, /api/me/profile, and /api/me/assets all expose equipped_identity without altering avatar_url
    const authMeRes = await fetchApp("/api/auth/me", {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(authMeRes.status).toBe(200);
    const authMe = await authMeRes.json();
    expect(authMe.user.avatar_url).toBe(aliceOAuthAvatar);
    expect(authMe.equipped_identity).not.toBeNull();
    expect(authMe.equipped_identity.session_id).toBe(session1);

    const profileRes = await fetchApp("/api/me/profile", {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(profileRes.status).toBe(200);
    const profile = await profileRes.json();
    expect(profile.user.avatar_url).toBe(aliceOAuthAvatar);
    expect(profile.equipped_identity).toEqual(authMe.equipped_identity);

    const assetsRes = await fetchApp("/api/me/assets", {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(assetsRes.status).toBe(200);
    const assetsData = await assetsRes.json();
    expect(assetsData.equipped_identity_id).toBe(session1);
    expect(assetsData.identities.length).toBe(2);
    expect(assetsData.user.avatar_url).toBe(aliceOAuthAvatar);

    // Switch to session2
    const switchRes = await fetchApp("/api/me/identity/equip", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ session_id: session2 }),
    });
    expect(switchRes.status).toBe(200);

    // Simulate OAuth re-login via upsertUser and fresh JWT token
    const reloggedUser = await userManager.upsertUser({
      primary_provider: "github",
      provider_id: userA.metadata?.providers?.github?.id,
      email: userA.email,
      display_name: "Alice Sovereign",
      avatar_url: aliceOAuthAvatar,
    });
    expect(reloggedUser.avatar_url).toBe(aliceOAuthAvatar);
    expect(reloggedUser.metadata?.equipped_identity_id).toBe(session2);

    const freshTokenA = await createAuthToken(reloggedUser);
    const reloginMeRes = await fetchApp("/api/auth/me", {
      headers: { Authorization: `Bearer ${freshTokenA}` },
    });
    expect(reloginMeRes.status).toBe(200);
    const reloginMe = await reloginMeRes.json();
    expect(reloginMe.user.avatar_url).toBe(aliceOAuthAvatar);
    expect(reloginMe.equipped_identity?.session_id).toBe(session2);

    // Unequip with null (and verify idempotent second unequip)
    for (let attempt = 0; attempt < 2; attempt++) {
      const unequipRes = await fetchApp("/api/me/identity/equip", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${freshTokenA}`,
        },
        body: JSON.stringify({ session_id: null }),
      });
      expect(unequipRes.status).toBe(200);
      const unequipData = await unequipRes.json();
      expect(unequipData.success).toBe(true);
      expect(unequipData.equipped_identity_id).toBeNull();
      expect(unequipData.equipped_identity).toBeNull();
    }

    // Confirm /api/auth/me, /api/me/profile, /api/me/assets, and DB row show unequipped state & untouched OAuth avatar_url
    const afterUnequipMe = await (
      await fetchApp("/api/auth/me", { headers: { Authorization: `Bearer ${freshTokenA}` } })
    ).json();
    expect(afterUnequipMe.equipped_identity).toBeNull();
    expect(afterUnequipMe.user.avatar_url).toBe(aliceOAuthAvatar);

    const afterUnequipProfile = await (
      await fetchApp("/api/me/profile", { headers: { Authorization: `Bearer ${freshTokenA}` } })
    ).json();
    expect(afterUnequipProfile.equipped_identity).toBeNull();
    expect(afterUnequipProfile.user.avatar_url).toBe(aliceOAuthAvatar);

    const afterUnequipAssets = await (
      await fetchApp("/api/me/assets", { headers: { Authorization: `Bearer ${freshTokenA}` } })
    ).json();
    expect(afterUnequipAssets.equipped_identity_id).toBeNull();
    expect(afterUnequipAssets.identities.length).toBe(2);

    const dbRows = await sessionManager.getStorage().query<{ avatar_url: string | null }>(
      "SELECT avatar_url FROM users WHERE id = ?",
      [userA.id]
    );
    expect(dbRows[0]?.avatar_url).toBe(aliceOAuthAvatar);
  });

  test("derived identity traits match consistently between /api/me/assets, /api/me/identity/equip, and /api/auth/me even when d_prime is NULL", async () => {
    const nullMetricSessionId = `sess_null_dprime_${crypto.randomUUID().slice(0, 8)}`;
    await sessionManager.getStorage().run(
      `INSERT INTO completed_sessions (
        id, subject_name, subject_type, locale, total_trials, warmup_trials,
        completed_trials, total_duration_ms, final_score, quadrant_code,
        first_order_accuracy, second_order_accuracy, reversals_count,
        d_star, d_prime, meta_d_prime, m_ratio, calibration_bias,
        brier_score, ive, coachability_index, risk_attitude, created_at, user_id, visibility
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        nullMetricSessionId,
        "Alice Null dPrime",
        "HUMAN",
        "zh-CN",
        10,
        2,
        10,
        12000,
        50,
        "Q3-SEN",
        0.9,
        0.85,
        3,
        2.5, // d_star >= 2.0 -> L3 acuity
        null, // d_prime NULL -> must fall back to d_star consistently
        null,
        0.5, // < 0.7 -> L1 metacog
        0.3, // |0.3| > 0.22 -> L1 calibration
        0.15,
        0.6,
        50,
        "MODERATE_RATIONAL",
        new Date().toISOString(),
        userA.id,
        "anonymous",
      ]
    );

    const assetsRes = await fetchApp("/api/me/assets", {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(assetsRes.status).toBe(200);
    const assetsData = await assetsRes.json();
    const assetIdentity = assetsData.identities.find((i: any) => i.session_id === nullMetricSessionId);
    expect(assetIdentity).toBeDefined();
    expect(assetIdentity.traits).toEqual({
      acuity_tier: 3,
      metacog_tier: 1,
      calibration_tier: 1,
      accuracy_tier: 3,
    });

    const equipRes = await fetchApp("/api/me/identity/equip", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ session_id: nullMetricSessionId }),
    });
    expect(equipRes.status).toBe(200);
    const equipData = await equipRes.json();
    expect(equipData.equipped_identity).toEqual(assetIdentity);

    const meRes = await fetchApp("/api/auth/me", {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(meRes.status).toBe(200);
    const meData = await meRes.json();
    expect(meData.equipped_identity).toEqual(assetIdentity);
  });
});
