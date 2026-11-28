import { describe, test, expect, beforeEach } from "bun:test";
import { LocalSqliteAdapter } from "../src/storage/local_sqlite";
import { SessionManager } from "../src/backend/session_manager";
import { app, getDefaultSessionManager, userManager } from "../src/backend/server";
import { createAuthToken } from "../src/backend/auth/jwt";

function insertSession(
  adapter: LocalSqliteAdapter,
  data: {
    id: string;
    name: string;
    user_id?: string | null;
    visibility?: "private" | "anonymous" | "public" | null;
    quadrant_code?: string;
    first_order_accuracy?: number;
    d_prime?: number;
    d_star?: number;
    m_ratio?: number;
    calibration_bias?: number;
    ive?: number;
    final_score?: number;
    created_at?: string;
  }
) {
  adapter.runSync!(
    `INSERT OR REPLACE INTO completed_sessions (
      id, subject_name, subject_type, locale, total_trials, warmup_trials,
      completed_trials, total_duration_ms, final_score, quadrant_code,
      first_order_accuracy, second_order_accuracy, reversals_count,
      d_star, d_prime, meta_d_prime, m_ratio, calibration_bias,
      brier_score, ive, coachability_index, risk_attitude, created_at, user_id, visibility
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.id,
      data.name,
      "HUMAN",
      "en-US",
      20,
      5,
      20,
      4000,
      data.final_score ?? 100,
      data.quadrant_code ?? "Q1-CAL",
      data.first_order_accuracy ?? 0.8,
      0.8,
      3,
      data.d_star ?? 0.7,
      data.d_prime ?? 1.5,
      1.3,
      data.m_ratio ?? 0.9,
      data.calibration_bias ?? 0.0,
      0.12,
      data.ive ?? 0.5,
      55,
      "MODERATE_RATIONAL",
      data.created_at ?? "2026-10-01T00:00:00.000Z",
      data.user_id ?? null,
      data.visibility ?? "anonymous",
    ]
  );
}

describe("Cognitive Neighborhood KNN & Percentile Rank Engine", () => {
  let adapter: LocalSqliteAdapter;
  let sm: SessionManager;

  beforeEach(() => {
    adapter = new LocalSqliteAdapter(":memory:");
    sm = new SessionManager(adapter);
  });

  test("computes mid-rank percentiles for accuracy, d', m_ratio, and ascending |calibration_bias| with distinct-user deduplication", async () => {
    // Population of 4 distinct subjects (one user has an older duplicate session that must be deduplicated)
    // Target: acc=0.80, d'=1.50, m_ratio=1.10, bias=-0.05 (|bias|=0.05)
    insertSession(adapter, {
      id: "target-s",
      name: "Target User",
      user_id: "u-target",
      visibility: "public",
      first_order_accuracy: 0.8,
      d_prime: 1.5,
      m_ratio: 1.1,
      calibration_bias: -0.05,
      d_star: 0.75,
      ive: 0.6,
      created_at: "2026-10-05T00:00:00.000Z",
    });

    // Older session for u-target that must NOT appear as a peer or double-count in percentiles
    insertSession(adapter, {
      id: "target-old",
      name: "Target Old",
      user_id: "u-target",
      visibility: "public",
      first_order_accuracy: 0.2,
      d_prime: 0.1,
      m_ratio: 0.2,
      calibration_bias: 0.8,
      d_star: 0.75,
      ive: 0.6,
      created_at: "2026-10-01T00:00:00.000Z",
    });

    // Peer 1: worse acc (0.6), tied d' (1.5), worse m_ratio (0.7), worse |bias| (0.20)
    insertSession(adapter, {
      id: "peer-1",
      name: "Peer One",
      user_id: "u-1",
      visibility: "anonymous",
      first_order_accuracy: 0.6,
      d_prime: 1.5,
      m_ratio: 0.7,
      calibration_bias: 0.2,
      d_star: 0.7,
      ive: 0.55,
      created_at: "2026-10-02T00:00:00.000Z",
    });

    // Peer 2: better acc (0.9), worse d' (1.0), worse m_ratio (0.8), better |bias| (0.01)
    insertSession(adapter, {
      id: "peer-2",
      name: "Peer Two",
      user_id: "u-2",
      visibility: "public",
      first_order_accuracy: 0.9,
      d_prime: 1.0,
      m_ratio: 0.8,
      calibration_bias: 0.01,
      d_star: 0.5,
      ive: 0.4,
      created_at: "2026-10-03T00:00:00.000Z",
    });

    // Peer 3: tied acc (0.8), better d' (2.2), better m_ratio (1.3), worse |bias| (-0.30)
    insertSession(adapter, {
      id: "peer-3",
      name: "Peer Three",
      user_id: "u-3",
      visibility: "public",
      first_order_accuracy: 0.8,
      d_prime: 2.2,
      m_ratio: 1.3,
      calibration_bias: -0.3,
      d_star: 0.85,
      ive: 0.8,
      created_at: "2026-10-04T00:00:00.000Z",
    });

    // Private session from another user: MUST be excluded from both percentiles and KNN
    insertSession(adapter, {
      id: "peer-private",
      name: "Secret Peer",
      user_id: "u-secret",
      visibility: "private",
      first_order_accuracy: 0.99,
      d_prime: 3.0,
      m_ratio: 1.9,
      calibration_bias: 0.0,
      d_star: 0.75,
      ive: 0.6,
      created_at: "2026-10-04T12:00:00.000Z",
    });

    const result = await sm.getCognitiveNeighborhoodAsync("target-s", {
      locale: "en-US",
      k: 15,
    });

    expect(result.session_id).toBe("target-s");
    expect(result.population_size).toBe(4);
    expect(result.neighbors.map((n) => n.id)).not.toContain("target-old");
    expect(result.neighbors.map((n) => n.id)).not.toContain("peer-private");
    expect(result.neighbors.length).toBe(3);

    // Mid-rank percentiles over 4 subjects:
    // acc: worse=1 (0.6), equal=2 (0.8, 0.8) => (1 + 0.5 * 2) / 4 * 100 = 50.0
    expect(result.percentiles.accuracy.percentile).toBe(50);
    expect(result.percentiles.accuracy.top_percent).toBe(50);

    // d_prime: worse=1 (1.0), equal=2 (1.5, 1.5) => (1 + 0.5 * 2) / 4 * 100 = 50.0
    expect(result.percentiles.d_prime.percentile).toBe(50);

    // m_ratio: worse=2 (0.7, 0.8), equal=1 (1.1) => (2 + 0.5 * 1) / 4 * 100 = 62.5
    expect(result.percentiles.m_ratio.percentile).toBe(62.5);
    expect(result.percentiles.m_ratio.top_percent).toBe(37.5);

    // |calibration_bias|: target=0.05; worse (larger |bias|)=2 (0.20, 0.30), equal=1 => 62.5
    expect(result.percentiles.calibration_bias.percentile).toBe(62.5);
    expect(result.percentiles.calibration_bias.top_percent).toBe(37.5);

    // Nearest neighbor in 4D [d_star, m_ratio, bias, ive]: peer-1 is closest to target-s
    expect(result.neighbors[0].id).toBe("peer-1");
    expect(typeof result.neighbors[0].peer_distance).toBe("number");
    expect(typeof result.neighbors[0].similarity).toBe("number");
    // Anonymous peer must stay masked
    expect(result.neighbors[0].name).not.toBe("Peer One");
    expect(result.neighbors[0].user_id).toBeNull();
  });

  test("returns at most 15 nearest peers across 20+ guest and authenticated subjects in 4D Euclidean order", async () => {
    insertSession(adapter, {
      id: "center-s",
      name: "Center",
      user_id: null,
      d_star: 0.5,
      m_ratio: 1.0,
      calibration_bias: 0.0,
      ive: 0.5,
    });

    for (let i = 1; i <= 20; i++) {
      const delta = i * 0.02;
      insertSession(adapter, {
        id: `guest-${i}`,
        name: `Guest ${i}`,
        user_id: null,
        d_star: Math.min(1, 0.5 + delta),
        m_ratio: 1.0,
        calibration_bias: 0.0,
        ive: 0.5,
      });
    }

    const res = await sm.getCognitiveNeighborhoodAsync("center-s", { k: 15, locale: "en-US" });
    expect(res.neighbors.length).toBe(15);
    expect(res.neighbors.map((n) => n.id)).toEqual(
      Array.from({ length: 15 }, (_, idx) => `guest-${idx + 1}`)
    );
    for (let i = 1; i < res.neighbors.length; i++) {
      expect(res.neighbors[i].peer_distance!).toBeGreaterThanOrEqual(res.neighbors[i - 1].peer_distance!);
    }
  });

  test("enforces private session authorization, sparse friends scope, and single-session insufficient_sample flag", async () => {
    insertSession(adapter, {
      id: "priv-s",
      name: "Private Owner",
      user_id: "owner-1",
      visibility: "private",
    });

    await expect(
      sm.getCognitiveNeighborhoodAsync("priv-s", { currentUserId: "other-user" })
    ).rejects.toThrow("Unauthorized");

    const ownerView = await sm.getCognitiveNeighborhoodAsync("priv-s", {
      currentUserId: "owner-1",
      scope: "friends",
      filterUserIds: ["owner-1", "friend-none"],
      friendUserIds: ["friend-none"],
    });
    expect(ownerView.neighbors.length).toBe(0);
    expect(ownerView.percentiles.accuracy.insufficient_sample).toBe(true);
    expect(ownerView.percentiles.accuracy.percentile).toBe(100);
  });

  test("GET /api/sessions/:id/neighborhood exposes neighborhood rankings, friends scope auth, and privacy checks", async () => {
    const defaultSm = getDefaultSessionManager();
    const defaultStorage = (defaultSm as any).storage as LocalSqliteAdapter;

    const ownerUser = await userManager.upsertUser({
      primary_provider: "github",
      provider_id: `knn_owner_${Date.now()}`,
      display_name: "KNN Owner",
    });
    const friendUser = await userManager.upsertUser({
      primary_provider: "github",
      provider_id: `knn_friend_${Date.now()}`,
      display_name: "KNN Friend",
    });
    await userManager.recordReferral(ownerUser.id, friendUser.id);

    const ownerSessId = `knn-http-owner-${Date.now()}`;
    const friendSessId = `knn-http-friend-${Date.now()}`;
    const privSessId = `knn-http-priv-${Date.now()}`;

    insertSession(defaultStorage, {
      id: ownerSessId,
      name: "KNN Owner",
      user_id: ownerUser.id,
      visibility: "public",
      d_star: 0.72,
      m_ratio: 1.05,
      calibration_bias: 0.02,
      ive: 0.65,
    });
    insertSession(defaultStorage, {
      id: friendSessId,
      name: "KNN Friend",
      user_id: friendUser.id,
      visibility: "public",
      d_star: 0.74,
      m_ratio: 1.02,
      calibration_bias: 0.04,
      ive: 0.6,
    });
    insertSession(defaultStorage, {
      id: privSessId,
      name: "Hidden Owner",
      user_id: ownerUser.id,
      visibility: "private",
    });

    const missingRes = await app.fetch(new Request("http://localhost/api/sessions/does-not-exist-knn/neighborhood"));
    expect(missingRes.status).toBe(404);

    const unauthFriendsRes = await app.fetch(
      new Request(`http://localhost/api/sessions/${ownerSessId}/neighborhood?scope=friends`)
    );
    expect(unauthFriendsRes.status).toBe(401);

    const privDeniedRes = await app.fetch(
      new Request(`http://localhost/api/sessions/${privSessId}/neighborhood`)
    );
    expect(privDeniedRes.status).toBe(403);

    const token = await createAuthToken(ownerUser);

    const friendsRes = await app.fetch(
      new Request(`http://localhost/api/sessions/${ownerSessId}/neighborhood?scope=friends&k=15`, {
        headers: { Cookie: `auth_token=${token}` },
      })
    );
    expect(friendsRes.status).toBe(200);
    const friendsBody = (await friendsRes.json()) as any;
    expect(friendsBody.scope).toBe("friends");
    expect(friendsBody.neighbors.length).toBe(1);
    expect(friendsBody.neighbors[0].id).toBe(friendSessId);
    expect(friendsBody.neighbors[0].is_friend).toBe(true);
    expect(friendsBody.percentiles.m_ratio.metric).toBe("m_ratio");
  });
});
