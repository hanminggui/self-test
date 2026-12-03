/**
 * Unified Server Entry & Cloudflare Workers / Bun Dual-Runtime Server
 * Serves REST endpoints, independent admin portal, health probes, and frontend SPA.
 */

import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import * as path from "path";
import * as fs from "fs";
import { SessionManager } from "./session_manager";
import { UserManager } from "./user_manager";
import { User } from "../storage/user";
import {
  createAuthToken,
  verifyAuthToken,
  setAuthCookie,
  clearAuthCookie,
  extractToken,
} from "./auth/jwt";
import { oauthService, OAuthService } from "./auth/oauth";
import { D1StorageAdapter } from "../storage/d1";
import type { D1Database } from "@cloudflare/workers-types";
import { MetacognitiveAction, SubjectType, TrialResponse, FinalAssessmentReport, CognitiveIdentityRecord } from "./models";
import { runWithLocale, normalizeLocale, DEFAULT_LOCALE, type SupportedLocale } from "../i18n";
import { getMythicArchetype } from "../frontend/components/share/mythicArchetypes";
import { getArcaneArchetype } from "../frontend/components/share/arcaneArchetypes";
import { getArchetypeDefinition } from "./archetype_matrix";
import {
  generateLeaderboardOverview,
  normalizeLeaderboardCohort,
  subjectDataPointToLeaderboardInput,
} from "./leaderboard";
import { computeDuelComparison } from "./duel_engine";

export type CloudflareBindings = {
  DB?: D1Database;
  ADMIN_PASSWORD?: string;
  ASSETS?: { fetch: (request: Request) => Promise<Response> };
  [key: string]: any;
};

export type AppVariables = {
  locale: SupportedLocale;
  sessionManager?: SessionManager;
  user?: User | null;
  userManager?: UserManager;
};

const app = new Hono<{ Bindings: CloudflareBindings; Variables: AppVariables }>();

app.use("*", cors({
  origin: "*",
  allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowHeaders: ["Content-Type", "Authorization", "X-Locale", "Accept-Language"],
}));

// i18n request context middleware
app.use("*", async (c, next) => {
  const queryLang = c.req.query("lang") || c.req.query("locale");
  const headerXLocale = c.req.header("X-Locale");
  const headerAcceptLang = c.req.header("Accept-Language");

  const raw = queryLang || headerXLocale || headerAcceptLang || DEFAULT_LOCALE;
  const locale = normalizeLocale(raw);
  c.set("locale", locale);

  return runWithLocale(locale, () => next());
});

// Admin credentials
export const ADMIN_PASSWORD = (typeof process !== "undefined" && process.env?.ADMIN_PASSWORD) || "admin888";
const HOST = (typeof process !== "undefined" && process.env?.HOST) || "0.0.0.0";
const PORT = parseInt((typeof process !== "undefined" && process.env?.PORT) || "8000", 10);

const getAdminPassword = (c: any): string => {
  return c.env?.ADMIN_PASSWORD || (typeof process !== "undefined" && process.env?.ADMIN_PASSWORD) || ADMIN_PASSWORD;
};

export function printAdminBanner(host: string = HOST, port: number = PORT) {
  const displayHost = host === "0.0.0.0" ? "localhost" : host;
  const adminLink = `http://${displayHost}:${port}/admin?token=${ADMIN_PASSWORD}`;
  const banner = `
========================================================================
  🧠 二元认知评测系统 (Metacognitive Testing System - Bun & Hono)
  🌐 正常受测者答题页面: http://${displayHost}:${port}/
  🔑 管理控制台免密链接: ${adminLink}
  🔒 管理员访问密码:   ${ADMIN_PASSWORD}
========================================================================
`;
  console.log(banner);
}

// Default Bun local storage instance (lazily initialized for edge runtimes like Cloudflare Workers)
let _defaultSessionManager: SessionManager | null = null;
export function getDefaultSessionManager(): SessionManager {
  if (!_defaultSessionManager) {
    if (typeof Bun === "undefined") {
      const edgeStorage: import("../storage/adapter").StorageAdapter = {
        engine: "edge_fallback",
        query: async () => [],
        run: async () => ({ changes: 0 }),
        exec: async () => {},
      };
      _defaultSessionManager = new SessionManager(edgeStorage);
    } else {
      _defaultSessionManager = new SessionManager();
    }
  }
  return _defaultSessionManager;
}

export const sessionManager: SessionManager = new Proxy({} as SessionManager, {
  get(_target, prop, receiver) {
    if (prop === "then" || prop === "$$typeof" || prop === "toJSON") {
      return undefined;
    }
    const sm = getDefaultSessionManager();
    const val = Reflect.get(sm, prop, sm);
    if (typeof val === "function") {
      return val.bind(sm);
    }
    return val;
  },
  set(_target, prop, value) {
    const sm = getDefaultSessionManager();
    return Reflect.set(sm, prop, value, sm);
  },
  has(_target, prop) {
    const sm = getDefaultSessionManager();
    return Reflect.has(sm, prop);
  },
  getPrototypeOf(_target) {
    const sm = getDefaultSessionManager();
    return Reflect.getPrototypeOf(sm);
  },
});

let _defaultUserManager: UserManager | null = null;
export function getDefaultUserManager(): UserManager {
  if (!_defaultUserManager) {
    _defaultUserManager = new UserManager(getDefaultSessionManager().getStorage());
  }
  return _defaultUserManager;
}

export const userManager: UserManager = new Proxy({} as UserManager, {
  get(_target, prop, receiver) {
    if (prop === "then" || prop === "$$typeof" || prop === "toJSON") {
      return undefined;
    }
    const um = getDefaultUserManager();
    const val = Reflect.get(um, prop, um);
    if (typeof val === "function") {
      return val.bind(um);
    }
    return val;
  },
  set(_target, prop, value) {
    const um = getDefaultUserManager();
    return Reflect.set(um, prop, value, um);
  },
  has(_target, prop) {
    const um = getDefaultUserManager();
    return Reflect.has(um, prop);
  },
  getPrototypeOf(_target) {
    const um = getDefaultUserManager();
    return Reflect.getPrototypeOf(um);
  },
});

export { oauthService, OAuthService };

export const DEV_DEFAULT_USER: User = {
  id: "usr_dev_explorer",
  display_name: "Dev Explorer",
  email: "dev@self-test.local",
  avatar_url: null,
  primary_provider: "github",
  created_at: "2026-10-01T00:00:00.000Z",
  updated_at: "2026-10-01T00:00:00.000Z",
  metadata: {
    badge: "Local Dev",
    trust_level: 4,
  },
};

export function isLocalDevEnvironment(): boolean {
  if (typeof process === "undefined") return false;
  if (process.env.NODE_ENV === "production" || process.env.NODE_ENV === "test") {
    return false;
  }
  if (process.env.DEV_AUTO_LOGIN === "false" || process.env.DEV_AUTO_LOGIN === "0") {
    return false;
  }
  return true;
}

export async function ensureDevUser(um: UserManager): Promise<User> {
  try {
    let user = await um.getUserById(DEV_DEFAULT_USER.id);
    if (!user) {
      user = await um.upsertUser({
        id: DEV_DEFAULT_USER.id,
        email: DEV_DEFAULT_USER.email,
        display_name: DEV_DEFAULT_USER.display_name,
        primary_provider: DEV_DEFAULT_USER.primary_provider,
        avatar_url: DEV_DEFAULT_USER.avatar_url,
        metadata: DEV_DEFAULT_USER.metadata,
      });
    }
    return user;
  } catch (err) {
    return DEV_DEFAULT_USER;
  }
}

// Cache D1-backed SessionManager and UserManager instances per D1 database binding
const d1SessionManagers = new WeakMap<object, SessionManager>();
const d1UserManagers = new WeakMap<object, UserManager>();

export function getSessionManagerForContext(c: any): SessionManager {
  if (c.get?.("sessionManager")) {
    return c.get("sessionManager");
  }
  if (c.env?.sessionManager) {
    return c.env.sessionManager;
  }
  const db = c.env?.DB;
  if (db) {
    let sm = d1SessionManagers.get(db);
    if (!sm) {
      sm = new SessionManager(new D1StorageAdapter(db));
      d1SessionManagers.set(db, sm);
    }
    return sm;
  }
  return sessionManager;
}

export function getUserManagerForContext(c: any): UserManager {
  if (c.get?.("userManager")) {
    return c.get("userManager");
  }
  if (c.env?.userManager) {
    return c.env.userManager;
  }
  const db = c.env?.DB;
  if (db) {
    let um = d1UserManagers.get(db);
    if (!um) {
      um = new UserManager(new D1StorageAdapter(db));
      d1UserManagers.set(db, um);
    }
    return um;
  }
  return userManager;
}

// Auth extraction middleware
app.use("*", async (c, next) => {
  const token = extractToken(c);
  if (token) {
    const payload = await verifyAuthToken(token);
    if (payload && payload.id) {
      const um = getUserManagerForContext(c);
      const user = await um.getUserById(payload.id);
      if (user) {
        c.set("user", user);
        return next();
      }
      // If user row is temporarily unavailable in memory adapter, fallback to JWT payload
      c.set("user", {
        id: payload.id,
        email: payload.email,
        display_name: payload.display_name,
        avatar_url: payload.avatar_url,
        primary_provider: payload.primary_provider,
        created_at: new Date(payload.iat * 1000).toISOString(),
        updated_at: new Date(payload.iat * 1000).toISOString(),
        metadata: payload.metadata,
      });
      return next();
    }
    // Explicit token failed verification: never fall back to local dev auto-login
    c.set("user", null);
    return next();
  }

  // Local development auto-login: if in local dev and user didn't explicitly log out into guest mode
  if (isLocalDevEnvironment()) {
    const isGuestLoggedOut = getCookie(c, "dev_guest_mode") === "1";
    if (!isGuestLoggedOut) {
      const um = getUserManagerForContext(c);
      const devUser = await ensureDevUser(um);
      c.set("user", devUser);
      return next();
    }
  }

  c.set("user", null);
  return next();
});

function getOrigin(c: any): string {
  const reqUrl = new URL(c.req.url);
  const proto = c.req.header("x-forwarded-proto") || reqUrl.protocol.replace(":", "");
  const host = c.req.header("x-forwarded-host") || c.req.header("host") || reqUrl.host;
  return `${proto}://${host}`;
}

// --- REST API Routes ---

// 0. Diagnostic Health Probe Endpoint (GitHub Issue #5)
app.get("/api/health", async (c) => {
  const sm = getSessionManagerForContext(c);
  const isCloudflare = Boolean(c.env?.DB) || typeof Bun === "undefined" || (typeof navigator !== "undefined" && (navigator.userAgent?.includes("Cloudflare-Workers") || navigator.userAgent?.includes("Cloudflare")));
  const runtime = isCloudflare ? "cloudflare-workers" : "bun";

  const isD1 = sm.storage instanceof D1StorageAdapter || (sm.storage as any).engine === "cloudflare_d1";
  const storageEngine = isD1 ? "cloudflare_d1" : "local_sqlite";

  let connected = false;
  let dbError: string | undefined = undefined;
  try {
    const res = await sm.storage.query("SELECT 1 AS probe");
    connected = Array.isArray(res) && res.length > 0;
  } catch (err: any) {
    dbError = err?.message || String(err);
  }

  const responseBody = {
    status: connected ? "healthy" : "degraded",
    environment: runtime,
    runtime,
    storage: storageEngine,
    storage_engine: storageEngine,
    connected,
    database: {
      connected,
      ...(dbError ? { error: dbError } : {}),
    },
  };

  return c.json(responseBody, connected ? 200 : 503);
});

// 1. Start Session
app.post("/api/sessions/start", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const locale = c.get("locale");
  const sm = getSessionManagerForContext(c);
  const user = c.get("user");
  const subjectType = body.subject_type || SubjectType.HUMAN;

  // Anti-anonymous gating: non-human / agent sessions require an explicitly authenticated user token
  if (subjectType !== SubjectType.HUMAN) {
    const token = extractToken(c);
    if (!user || !token) {
      return c.json(
        {
          error: "Authentication required to start an AI agent evaluation session.",
          code: "UNAUTHORIZED_AGENT",
        },
        401
      );
    }
  }

  const userId = subjectType !== SubjectType.HUMAN ? user!.id : (body.user_id || user?.id || null);
  const referrerSessionId = body.referrer_session_id || body.metadata?.referrer_session_id || null;
  const referrerId = body.referrer_id || c.req.query("ref") || c.req.query("referrer_id") || null;
  const sourceSessionId = body.source_session_id || c.req.query("source_session_id") || referrerSessionId || null;
  let resolvedReferrerId = referrerId;

  if (!resolvedReferrerId && sourceSessionId) {
    try {
      const rows = (await sm.storage.query(
        "SELECT user_id FROM completed_sessions WHERE id = ?",
        [sourceSessionId]
      )) as any[];
      if (rows && rows.length > 0 && rows[0].user_id) {
        resolvedReferrerId = rows[0].user_id;
      }
    } catch {}
  }
  const session = await sm.createSessionAsync({
    sessionId: body.session_id,
    userId,
    visibility: body.visibility || user?.metadata?.default_visibility,
    referrerSessionId,
    subjectName: body.subject_name || (user ? user.display_name : undefined),
    subjectType,
    totalTrials: body.total_trials ?? 30,
    warmupTrials: body.warmup_trials ?? 10,
    initialDelta: body.initial_delta ?? 0.50,
    seed: body.seed,
    persona: body.persona,
    thinkingEffort: body.thinking_effort,
    metadata: {
      locale,
      ...(referrerSessionId ? { referrer_session_id: referrerSessionId } : {}),
      ...(user ? { user_id: user.id, user_display_name: user.display_name, avatar_url: user.avatar_url } : {}),
      ...(resolvedReferrerId ? { referrer_id: resolvedReferrerId } : {}),
      ...(sourceSessionId ? { source_session_id: sourceSessionId } : {}),
      ...(body.metadata || {}),
    },
  });

  if (userId && resolvedReferrerId && resolvedReferrerId !== userId) {
    const um = getUserManagerForContext(c);
    try {
      await um.recordReferral(resolvedReferrerId, userId, sourceSessionId);
    } catch (e) {
      console.warn("Failed to record referral on session start:", e);
    }
  }

  return c.json(await sm.getTrialRequestAsync(session.sessionId, locale));
});

// 2. Get current trial
app.get("/api/sessions/:id/trial", async (c) => {
  const id = c.req.param("id");
  const locale = c.get("locale");
  const sm = getSessionManagerForContext(c);
  try {
    return c.json(await sm.getTrialRequestAsync(id, locale));
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

// 3. Submit Phase 1
app.post("/api/sessions/:id/phase1", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json();
  const sm = getSessionManagerForContext(c);
  try {
    return c.json(await sm.submitPhase1Async(id, body.choice));
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// 4. Request Hint
app.post("/api/sessions/:id/hint", async (c) => {
  const id = c.req.param("id");
  const locale = c.get("locale");
  const sm = getSessionManagerForContext(c);
  try {
    return c.json(await sm.requestHintAsync(id, locale));
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// 5. Submit Phase 2
app.post("/api/sessions/:id/phase2", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json();
  const locale = c.get("locale");
  const sm = getSessionManagerForContext(c);
  try {
    return c.json(await sm.submitPhase2Async(
      id,
      body.action as MetacognitiveAction,
      body.confidence_level,
      body.revised_choice,
      undefined,
      locale
    ));
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

async function verifyAgentSessionAccess(
  c: Context,
  sm: SessionManager,
  sessionId: string
): Promise<Response | null> {
  let subjectType: string | null = null;
  let ownerUserId: string | null = null;

  const active = await sm.getSessionAsync(sessionId).catch(() => null);
  if (active) {
    subjectType = active.subjectType;
    ownerUserId = active.userId ?? null;
  } else {
    try {
      const rows = (await sm.storage.query(
        "SELECT subject_type, user_id FROM completed_sessions WHERE id = ?",
        [sessionId]
      )) as any[];
      if (rows && rows.length > 0) {
        subjectType = rows[0].subject_type;
        ownerUserId = rows[0].user_id ?? null;
      }
    } catch {}
  }

  if (subjectType && subjectType !== SubjectType.HUMAN) {
    const user = c.get("user");
    const token = extractToken(c);
    if (!user || !token) {
      return c.json(
        {
          error: "Authentication required to access an AI agent evaluation session.",
          code: "UNAUTHORIZED_AGENT",
        },
        401
      );
    }
    if (ownerUserId && ownerUserId !== user.id) {
      return c.json(
        {
          error: "Forbidden: agent evaluation session belongs to another user.",
          code: "FORBIDDEN_AGENT_SESSION",
        },
        403
      );
    }
  }
  return null;
}

// 6. Unified step
app.post("/api/sessions/step", async (c) => {
  const body = await c.req.json() as TrialResponse;
  const sm = getSessionManagerForContext(c);
  if (body?.session_id) {
    const denied = await verifyAgentSessionAccess(c, sm, body.session_id);
    if (denied) return denied;
  }
  try {
    return c.json(await sm.processStepAsync(body));
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// 7. Get Report
app.get("/api/sessions/:id/report", async (c) => {
  const id = c.req.param("id");
  const locale = c.get("locale");
  const sm = getSessionManagerForContext(c);
  try {
    return c.json(await sm.getReportAsync(id, locale));
  } catch (e: any) {
    return c.json({ error: e.message }, 404);
  }
});

// 7a-2. Cognitive Neighborhood KNN & Percentile Ranks (GitHub Issue #21)
app.get("/api/sessions/:id/neighborhood", async (c) => {
  const id = c.req.param("id");
  const locale = c.get("locale");
  const scopeRaw = (c.req.query("scope") || "global").toLowerCase();
  const scope: "global" | "friends" = scopeRaw === "friends" ? "friends" : "global";
  const kParam = c.req.query("k");
  const parsedK = kParam ? parseInt(kParam, 10) : undefined;
  const k = Number.isFinite(parsedK) ? parsedK : 15;

  const user = c.get("user");
  const authHeader = c.req.header("Authorization") || "";
  const tokenQuery = c.req.query("token") || "";
  const isAdmin =
    Boolean(ADMIN_PASSWORD) &&
    (authHeader.replace("Bearer ", "") === ADMIN_PASSWORD || tokenQuery === ADMIN_PASSWORD);

  if (scope === "friends" && !user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const sm = getSessionManagerForContext(c);
  const um = getUserManagerForContext(c);
  let filterUserIds: string[] | undefined;
  let friendUserIds: string[] = [];

  if (scope === "friends" && user) {
    friendUserIds = await um.getFriendUserIds(user.id);
    filterUserIds = [user.id, ...friendUserIds];
  } else if (user) {
    friendUserIds = await um.getFriendUserIds(user.id);
  }

  try {
    const data = await sm.getCognitiveNeighborhoodAsync(id, {
      locale,
      k,
      scope,
      currentUserId: user?.id || null,
      isAdmin,
      filterUserIds,
      friendUserIds,
    });
    return c.json(data);
  } catch (e: any) {
    const msg = e?.message || "Failed to load cognitive neighborhood";
    const status = msg.includes("Unauthorized") ? 403 : msg.includes("not found") ? 404 : 400;
    return c.json({ error: msg }, status);
  }
});

// 7b. Public Read-Only Share Endpoints (GitHub Issue #8)
app.get("/api/share/:id", async (c) => {
  const id = c.req.param("id");
  const locale = c.get("locale");
  const sm = getSessionManagerForContext(c);
  try {
    return c.json(await sm.getReportAsync(id, locale));
  } catch (e: any) {
    return c.json({ error: e.message || "Report not found" }, 404);
  }
});

app.get("/api/sessions/:id", async (c) => {
  const id = c.req.param("id");
  const locale = c.get("locale");
  const sm = getSessionManagerForContext(c);
  try {
    return c.json(await sm.getReportAsync(id, locale));
  } catch (e: any) {
    return c.json({ error: e.message || "Report not found" }, 404);
  }
});

// 7b. Update Execution Metadata
async function handleUpdateSessionMetadata(c: Context) {
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => ({}));
  const sm = getSessionManagerForContext(c);
  const denied = await verifyAgentSessionAccess(c, sm, id);
  if (denied) return denied;
  try {
    const updated = await sm.updateSessionMetadataAsync(id, body);
    return c.json({ success: true, report: updated });
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
}

app.post("/api/sessions/:id/metadata", handleUpdateSessionMetadata);
app.patch("/api/sessions/:id/metadata", handleUpdateSessionMetadata);

// 7c. Update Session Visibility (GitHub Issue #15: Three-Tier Session Visibility Engine)
const handleUpdateSessionVisibility = async (c: Context) => {
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => ({}));
  const visibility = body.visibility;
  const user = c.get("user");
  const authHeader = c.req.header("Authorization") || "";
  const tokenQuery = c.req.query("token") || "";
  const isAdmin = authHeader.replace("Bearer ", "") === ADMIN_PASSWORD || tokenQuery === ADMIN_PASSWORD;
  const sm = getSessionManagerForContext(c);
  try {
    const res = await sm.updateSessionVisibilityAsync(id, visibility, user?.id, isAdmin);
    return c.json(res);
  } catch (e: any) {
    const msg = e.message || "Failed to update visibility";
    const status = msg.includes("Unauthorized")
      ? 403
      : msg.includes("Authentication required")
      ? 401
      : msg.includes("not found")
      ? 404
      : 400;
    return c.json({ error: msg }, status);
  }
};

app.patch("/api/sessions/:id/visibility", handleUpdateSessionVisibility);
app.post("/api/sessions/:id/visibility", handleUpdateSessionVisibility);
app.put("/api/sessions/:id/visibility", handleUpdateSessionVisibility);

// 8. Cohort Scatter
app.get("/api/cohort/scatter", async (c) => {
  const currentSessionId = c.req.query("current_session_id");
  const scope = (c.req.query("scope") || "global").toLowerCase();
  const locale = c.get("locale");
  const budgetParam = c.req.query("budget_per_octant") || c.req.query("budget");
  const parsedBudget = budgetParam ? parseInt(budgetParam, 10) : undefined;
  const budgetPerOctant = Number.isFinite(parsedBudget) ? parsedBudget : undefined;
  const sm = getSessionManagerForContext(c);
  const user = c.get("user");
  const um = getUserManagerForContext(c);

  if (scope === "friends" || scope === "self") {
    if (!user) {
      return c.json({ error: "Unauthorized" }, 401);
    }
  }

  let filterUserIds: string[] | undefined = undefined;
  let friendUserIds: string[] = [];

  if (scope === "friends" && user) {
    friendUserIds = await um.getFriendUserIds(user.id);
    filterUserIds = [user.id, ...friendUserIds];
  } else if (scope === "self" && user) {
    filterUserIds = [user.id];
  }

  return c.json(
    await sm.getCohortScatterDataAsync(currentSessionId, locale, {
      scope,
      currentUserId: user?.id || null,
      filterUserIds,
      friendUserIds,
      budgetPerOctant,
    })
  );
});

// 8.1 Multi-Dimensional Leaderboard & TOPSIS Overview (ADR 0003 / Spec v2.3)
app.get("/api/leaderboard/overview", async (c) => {
  const currentSessionId = c.req.query("current_session_id");
  const cohortParam = c.req.query("subject_type") || c.req.query("cohort");
  const cohort = normalizeLeaderboardCohort(cohortParam);
  const locale = c.get("locale");
  const user = c.get("user");
  const sm = getSessionManagerForContext(c);
  const subjects = await sm.getLeaderboardSubjectsAsync(currentSessionId, locale, user?.id || null);
  const inputs = subjects.map(subjectDataPointToLeaderboardInput);
  const overview = generateLeaderboardOverview(inputs, { cohort });
  return c.json(overview);
});

// 8.2 Computational Aesthetics Data Endpoint for Historical Auditing
app.get("/api/aesthetic/sessions", async (c) => {
  const sm = getSessionManagerForContext(c);
  try {
    const sessionRows = await sm["storage"].query<any>(
      "SELECT * FROM completed_sessions ORDER BY created_at DESC"
    );
    const recordRows = await sm["storage"].query<any>(
      "SELECT session_id, trial_index, difficulty_level, is_correct_first_order, is_correct_final, action, confidence_level, hints_unlocked, score_delta, duration_ms FROM session_records ORDER BY session_id, trial_index ASC"
    );

    const trialsBySession: Record<string, any[]> = {};
    for (const r of recordRows || []) {
      if (!trialsBySession[r.session_id]) trialsBySession[r.session_id] = [];
      trialsBySession[r.session_id].push({
        trial_index: r.trial_index,
        difficulty_level: r.difficulty_level ?? 0.5,
        is_correct_first_order: Boolean(r.is_correct_first_order),
        is_correct_final: Boolean(r.is_correct_final),
        action: r.action,
        confidence_level: r.confidence_level ?? 0.5,
        hints_unlocked: r.hints_unlocked ?? 0,
        score_delta: r.score_delta ?? 0,
        duration_ms: r.duration_ms ?? 1000,
      });
    }

    const sessions = (sessionRows || []).map((s: any) => {
      const trials = trialsBySession[s.id] || [];
      let sumConf = 0;
      let sumDuration = 0;
      let hintsCount = 0;
      let correctFirstCount = 0;
      let correctFinalCount = 0;

      trials.forEach((t) => {
        sumConf += t.confidence_level;
        sumDuration += t.duration_ms;
        if (t.hints_unlocked > 0) hintsCount++;
        if (t.is_correct_first_order) correctFirstCount++;
        if (t.is_correct_final) correctFinalCount++;
      });

      const avgConf = trials.length ? sumConf / trials.length : 0.5;
      let varianceConf = 0;
      trials.forEach((t) => {
        varianceConf += Math.pow(t.confidence_level - avgConf, 2);
      });
      const stdConf = trials.length ? Math.sqrt(varianceConf / trials.length) : 0;
      const avgDuration = trials.length ? sumDuration / trials.length : 0;

      return {
        id: s.id,
        subject_name: s.subject_name || "Unknown Explorer",
        subject_type: s.subject_type || "HUMAN",
        created_at: s.created_at,
        quadrant_code: s.quadrant_code,
        metrics: {
          d_prime: s.d_prime ?? 0,
          meta_d_prime: s.meta_d_prime ?? 0,
          m_ratio: s.m_ratio ?? 0,
          calibration_bias: s.calibration_bias ?? 0,
          brier_score: s.brier_score ?? 0,
          first_order_accuracy: s.first_order_accuracy ?? (trials.length ? correctFirstCount / trials.length : 0),
          second_order_accuracy: s.second_order_accuracy ?? (trials.length ? correctFinalCount / trials.length : 0),
          reversals_count: s.reversals_count ?? 0,
          ive: s.ive ?? 0,
          coachability_index: s.coachability_index ?? 0,
          total_duration_ms: s.total_duration_ms ?? sumDuration,
          final_score: s.final_score ?? 0,
          total_trials: s.total_trials ?? trials.length,
        },
        micro_metrics: {
          avg_confidence: avgConf,
          std_confidence: stdConf,
          avg_duration_ms: avgDuration,
          hint_trial_ratio: trials.length ? hintsCount / trials.length : 0,
          trial_count: trials.length,
        },
        trials,
      };
    });

    return c.json({ total: sessions.length, sessions });
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

// --- Auth & OAuth Matrix Routes ---

async function resolveUserEquippedIdentity(
  c: any,
  user: User | null | undefined
): Promise<CognitiveIdentityRecord | null> {
  const equippedId = user?.metadata?.equipped_identity_id;
  if (!user || !equippedId) return null;
  const sm = getSessionManagerForContext(c);
  return sm.getUserCognitiveIdentityBySessionIdAsync(user.id, equippedId);
}

// Current User Profile
app.get("/api/auth/me", async (c) => {
  let user = c.get("user");
  const explicitToken = extractToken(c);
  if (!user && !explicitToken && isLocalDevEnvironment()) {
    const isGuestLoggedOut = getCookie(c, "dev_guest_mode") === "1";
    if (!isGuestLoggedOut) {
      const um = getUserManagerForContext(c);
      user = await ensureDevUser(um);
      c.set("user", user);
    }
  }
  if (user && isLocalDevEnvironment() && !explicitToken) {
    // Automatically issue and set auth cookie for browser persistence in local dev
    const token = await createAuthToken(user);
    setAuthCookie(c, token);
  }
  const equippedIdentity = await resolveUserEquippedIdentity(c, user);
  return c.json({
    user: user || null,
    equipped_identity: equippedIdentity,
  });
});

// Dev environment quick login
app.all("/api/auth/dev-login", async (c) => {
  if (process.env.NODE_ENV === "production") {
    return c.json({ error: "Forbidden in production" }, 403);
  }
  deleteCookie(c, "dev_guest_mode", { path: "/" });
  const um = getUserManagerForContext(c);
  const devUser = await ensureDevUser(um);
  const token = await createAuthToken(devUser);
  setAuthCookie(c, token);
  const redirect = c.req.query("redirect");
  if (redirect) {
    return c.redirect(redirect);
  }
  return c.json({ success: true, user: devUser, token });
});

// Logout
app.post("/api/auth/logout", (c) => {
  clearAuthCookie(c);
  if (isLocalDevEnvironment()) {
    setCookie(c, "dev_guest_mode", "1", { path: "/" });
  }
  return c.json({ success: true });
});

// User Completed Sessions (Issue #9 & #13)
app.get("/api/auth/sessions", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const locale = c.get("locale");
  const sm = getSessionManagerForContext(c);
  const sessions = await sm.getUserSessionsAsync(user.id, locale);
  return c.json({ user, sessions });
});

// Personal Test History & Trajectory Endpoint (GitHub Issue #13)
app.get("/api/me/sessions", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const locale = c.get("locale");
  const sm = getSessionManagerForContext(c);
  const sessions = await sm.getUserSessionsAsync(user.id, locale);
  return c.json({ user, sessions });
});

// Claim Guest Unclaimed Sessions upon Authentication
app.post("/api/sessions/claim", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const body = await c.req.json().catch(() => ({}));
  const candidateIds: string[] = [];
  if (typeof body.session_id === "string" && body.session_id.trim()) {
    candidateIds.push(body.session_id.trim());
  }
  if (Array.isArray(body.session_ids)) {
    for (const id of body.session_ids) {
      if (typeof id === "string" && id.trim()) {
        candidateIds.push(id.trim());
      }
    }
  }
  const locale = c.get("locale");
  const sm = getSessionManagerForContext(c);
  const result = await sm.claimGuestSessionsAsync(user.id, candidateIds, locale);

  // Link referrals if any claimed session had invitation tracking
  const um = getUserManagerForContext(c);
  for (const claimedId of result.claimed) {
    const memSession = sm.getSession(claimedId);
    let referrerId = memSession?.metadata?.referrer_id;
    let sourceSessionId = memSession?.metadata?.source_session_id;

    if (!referrerId || !sourceSessionId) {
      try {
        const rows = (await sm.storage.query(
          "SELECT metadata_json FROM active_sessions WHERE id = ?",
          [claimedId]
        )) as any[];
        if (rows && rows.length > 0 && rows[0].metadata_json) {
          const meta = JSON.parse(rows[0].metadata_json);
          referrerId = referrerId || meta.referrer_id;
          sourceSessionId = sourceSessionId || meta.source_session_id;
        }
      } catch {}
    }

    if (!referrerId && sourceSessionId) {
      try {
        const sourceRows = (await sm.storage.query(
          "SELECT user_id FROM completed_sessions WHERE id = ?",
          [sourceSessionId]
        )) as any[];
        if (sourceRows && sourceRows.length > 0 && sourceRows[0].user_id) {
          referrerId = sourceRows[0].user_id;
        }
      } catch {}
    }

    if (referrerId && referrerId !== user.id) {
      try {
        await um.recordReferral(referrerId, user.id, sourceSessionId);
      } catch (e) {
        console.warn("Failed to link referral upon claiming:", e);
      }
    }
  }

  return c.json({
    success: true,
    claimed: result.claimed,
    sessions: result.sessions,
  });
});

// Explicit Referral Linking Endpoint (Issue #20)
app.post("/api/relations/referral", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const body = await c.req.json().catch(() => ({}));
  const referrerId = body.referrer_id;
  const sourceSessionId = body.source_session_id;
  if (!referrerId) {
    return c.json({ error: "referrer_id is required" }, 400);
  }
  const um = getUserManagerForContext(c);
  try {
    const relation = await um.recordReferral(referrerId, user.id, sourceSessionId);
    return c.json({ success: true, relation });
  } catch (err: any) {
    return c.json({ error: err.message }, 400);
  }
});

// Personal Cognitive Assets / Unlocked Archetype Collection
app.get("/api/me/assets", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const locale = c.get("locale");
  const sm = getSessionManagerForContext(c);
  const data = await sm.getUserCognitiveAssetsAsync(user.id, locale);
  const rawEquippedId = user.metadata?.equipped_identity_id ?? null;
  const equippedIdentity = rawEquippedId
    ? data.identities.find((identity) => identity.session_id === rawEquippedId) || null
    : null;
  return c.json({
    user,
    ...data,
    equipped_identity_id: equippedIdentity ? equippedIdentity.session_id : null,
  });
});

// Non-destructively equip or unequip a Cognitive Identity (ADR 0005)
app.post("/api/me/identity/equip", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== "object" || !("session_id" in body)) {
    return c.json({ error: "session_id must be a string or null" }, 400);
  }

  const rawSessionId = body.session_id;
  let targetSessionId: string | null = null;
  let equippedIdentity = null;

  if (rawSessionId === null) {
    targetSessionId = null;
  } else if (typeof rawSessionId === "string") {
    const trimmed = rawSessionId.trim();
    if (!trimmed) {
      return c.json({ error: "session_id must be a non-empty string or null" }, 400);
    }
    targetSessionId = trimmed;
  } else {
    return c.json({ error: "session_id must be a string or null" }, 400);
  }

  const sm = getSessionManagerForContext(c);
  if (targetSessionId !== null) {
    const lookup = await sm.getCompletedSessionIdentityLookupAsync(targetSessionId);
    if (!lookup.exists) {
      return c.json({ error: "Completed session not found" }, 404);
    }
    if (lookup.userId !== user.id) {
      return c.json({ error: "Forbidden: you do not own this session" }, 403);
    }
    equippedIdentity = lookup.identity;
  }

  const um = getUserManagerForContext(c);
  const updatedUser = await um.setEquippedIdentity(user.id, targetSessionId);
  const token = await createAuthToken(updatedUser);
  setAuthCookie(c, token);

  return c.json({
    success: true,
    equipped_identity_id: targetSessionId,
    equipped_identity: equippedIdentity,
  });
});

// Personal Profile & Visibility Settings Endpoints (GitHub Issue #14)
app.get("/api/me/profile", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const um = getUserManagerForContext(c);
  const freshUser = (await um.getUserById(user.id)) || user;
  const providers = um.getConnectedProviders(freshUser);
  const equippedIdentity = await resolveUserEquippedIdentity(c, freshUser);
  return c.json({
    user: freshUser,
    providers,
    equipped_identity: equippedIdentity,
  });
});

app.put("/api/me/profile", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const body = await c.req.json().catch(() => ({}));
  const um = getUserManagerForContext(c);
  try {
    const updated = await um.updateUserProfile(user.id, body);
    const token = await createAuthToken(updated);
    setAuthCookie(c, token);
    const providers = um.getConnectedProviders(updated);
    return c.json({ success: true, user: updated, providers });
  } catch (err: any) {
    return c.json({ error: err.message }, 400);
  }
});

// Unlink a secondary OAuth provider (GitHub Issue #14)
const handleUnlinkProvider = async (c: any) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const provider = c.req.param("provider");
  const um = getUserManagerForContext(c);
  try {
    const updated = await um.unlinkProvider(user.id, provider);
    const token = await createAuthToken(updated);
    setAuthCookie(c, token);
    const providers = um.getConnectedProviders(updated);
    return c.json({ success: true, user: updated, providers });
  } catch (err: any) {
    return c.json({ error: err.message }, 400);
  }
};

app.post("/api/me/providers/:provider/unlink", handleUnlinkProvider);
app.delete("/api/me/providers/:provider", handleUnlinkProvider);

// Initiate secondary OAuth provider linking (GitHub Issue #14)
app.get("/api/auth/link/:provider", (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const provider = c.req.param("provider");
  if (!["github", "linuxdo", "google"].includes(provider)) {
    return c.json({ error: "Invalid provider" }, 400);
  }
  // Store linking user ID in secure cookie for callback
  setCookie(c, "oauth_link_uid", user.id, {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    maxAge: 600,
  });
  return c.redirect(`/api/auth/${provider}`);
});

// OAuth: Enabled Providers Discovery Endpoint
app.get("/api/auth/providers", (c) => {
  const providers = oauthService.getEnabledProviders(c.env);
  return c.json({ providers });
});

// GitHub OAuth: Authorization Redirect
app.get("/api/auth/github", (c) => {
  if (!oauthService.isProviderEnabled("github", c.env)) {
    return c.json({ error: "GitHub authentication is disabled" }, 403);
  }
  const state = crypto.randomUUID();
  setCookie(c, "oauth_state", state, { httpOnly: true, sameSite: "Lax", path: "/", maxAge: 600 });
  const origin = getOrigin(c);
  const redirectUri = `${origin}/api/auth/github/callback`;
  const authUrl = oauthService.getGithubAuthUrl(state, redirectUri, c.env);
  return c.redirect(authUrl);
});

// GitHub OAuth: Callback
app.get("/api/auth/github/callback", async (c) => {
  if (!oauthService.isProviderEnabled("github", c.env)) {
    return c.json({ error: "GitHub authentication is disabled" }, 403);
  }
  const code = c.req.query("code");
  const state = c.req.query("state");
  const savedState = getCookie(c, "oauth_state");
  deleteCookie(c, "oauth_state", { path: "/" });

  if (!code) {
    return c.json({ error: "Missing authorization code" }, 400);
  }
  if (savedState && state && savedState !== state) {
    return c.json({ error: "Invalid state parameter" }, 400);
  }

  const origin = getOrigin(c);
  const redirectUri = `${origin}/api/auth/github/callback`;
  try {
    const profile = await oauthService.handleGithubCallback(code, redirectUri, c.env);
    const um = getUserManagerForContext(c);
    const linkUid = getCookie(c, "oauth_link_uid");
    deleteCookie(c, "oauth_link_uid", { path: "/" });

    if (linkUid) {
      try {
        const updated = await um.linkProvider(linkUid, "github", {
          id: profile.provider_id,
          email: profile.email,
          display_name: profile.display_name,
          avatar_url: profile.avatar_url,
          metadata: profile.metadata,
        });
        const token = await createAuthToken(updated);
        setAuthCookie(c, token);
        if (c.req.header("accept")?.includes("application/json") || c.req.query("json") === "1") {
          return c.json({ success: true, linked: true, user: updated });
        }
        return c.redirect("/settings?linked=github");
      } catch (linkErr: any) {
        if (c.req.header("accept")?.includes("application/json") || c.req.query("json") === "1") {
          return c.json({ error: linkErr.message }, 400);
        }
        return c.redirect(`/settings?error=${encodeURIComponent(linkErr.message)}`);
      }
    }

    const user = await um.upsertUser({
      primary_provider: "github",
      provider_id: profile.provider_id,
      email: profile.email,
      display_name: profile.display_name,
      avatar_url: profile.avatar_url,
      metadata: profile.metadata,
    });
    const token = await createAuthToken(user);
    setAuthCookie(c, token);

    if (c.req.header("accept")?.includes("application/json") || c.req.query("json") === "1") {
      return c.json({ success: true, token, user });
    }
    return c.redirect("/");
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

// LinuxDo OAuth: Authorization Redirect
app.get("/api/auth/linuxdo", (c) => {
  if (!oauthService.isProviderEnabled("linuxdo", c.env)) {
    return c.json({ error: "LinuxDo authentication is disabled" }, 403);
  }
  const state = crypto.randomUUID();
  setCookie(c, "oauth_state", state, { httpOnly: true, sameSite: "Lax", path: "/", maxAge: 600 });
  const origin = getOrigin(c);
  const redirectUri = `${origin}/api/auth/linuxdo/callback`;
  const authUrl = oauthService.getLinuxDoAuthUrl(state, redirectUri, c.env);
  return c.redirect(authUrl);
});

// LinuxDo OAuth: Callback
app.get("/api/auth/linuxdo/callback", async (c) => {
  if (!oauthService.isProviderEnabled("linuxdo", c.env)) {
    return c.json({ error: "LinuxDo authentication is disabled" }, 403);
  }
  const code = c.req.query("code");
  const state = c.req.query("state");
  const savedState = getCookie(c, "oauth_state");
  deleteCookie(c, "oauth_state", { path: "/" });

  if (!code) {
    return c.json({ error: "Missing authorization code" }, 400);
  }
  if (savedState && state && savedState !== state) {
    return c.json({ error: "Invalid state parameter" }, 400);
  }

  const origin = getOrigin(c);
  const redirectUri = `${origin}/api/auth/linuxdo/callback`;
  try {
    const profile = await oauthService.handleLinuxDoCallback(code, redirectUri, c.env);
    const um = getUserManagerForContext(c);
    const linkUid = getCookie(c, "oauth_link_uid");
    deleteCookie(c, "oauth_link_uid", { path: "/" });

    if (linkUid) {
      try {
        const updated = await um.linkProvider(linkUid, "linuxdo", {
          id: profile.provider_id,
          email: profile.email,
          display_name: profile.display_name,
          avatar_url: profile.avatar_url,
          metadata: profile.metadata,
        });
        const token = await createAuthToken(updated);
        setAuthCookie(c, token);
        if (c.req.header("accept")?.includes("application/json") || c.req.query("json") === "1") {
          return c.json({ success: true, linked: true, user: updated });
        }
        return c.redirect("/settings?linked=linuxdo");
      } catch (linkErr: any) {
        if (c.req.header("accept")?.includes("application/json") || c.req.query("json") === "1") {
          return c.json({ error: linkErr.message }, 400);
        }
        return c.redirect(`/settings?error=${encodeURIComponent(linkErr.message)}`);
      }
    }

    const user = await um.upsertUser({
      primary_provider: "linuxdo",
      provider_id: profile.provider_id,
      email: profile.email,
      display_name: profile.display_name,
      avatar_url: profile.avatar_url,
      metadata: profile.metadata,
    });
    const token = await createAuthToken(user);
    setAuthCookie(c, token);

    if (c.req.header("accept")?.includes("application/json") || c.req.query("json") === "1") {
      return c.json({ success: true, token, user });
    }
    return c.redirect("/");
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

// Google Identity OAuth: Authorization Redirect
app.get("/api/auth/google", (c) => {
  if (!oauthService.isProviderEnabled("google", c.env)) {
    return c.json({ error: "Google authentication is disabled" }, 403);
  }
  const state = crypto.randomUUID();
  setCookie(c, "oauth_state", state, { httpOnly: true, sameSite: "Lax", path: "/", maxAge: 600 });
  const origin = getOrigin(c);
  const redirectUri = `${origin}/api/auth/google/callback`;
  const authUrl = oauthService.getGoogleAuthUrl(state, redirectUri, c.env);
  return c.redirect(authUrl);
});

// Google Identity OAuth: Callback (with account deduplication by verified email)
app.get("/api/auth/google/callback", async (c) => {
  if (!oauthService.isProviderEnabled("google", c.env)) {
    return c.json({ error: "Google authentication is disabled" }, 403);
  }
  const code = c.req.query("code");
  const state = c.req.query("state");
  const savedState = getCookie(c, "oauth_state");
  deleteCookie(c, "oauth_state", { path: "/" });

  if (!code) {
    return c.json({ error: "Missing authorization code" }, 400);
  }
  if (savedState && state && savedState !== state) {
    return c.json({ error: "Invalid state parameter" }, 400);
  }

  const origin = getOrigin(c);
  const redirectUri = `${origin}/api/auth/google/callback`;
  try {
    const profile = await oauthService.handleGoogleCallback(code, redirectUri, c.env);
    const um = getUserManagerForContext(c);
    const linkUid = getCookie(c, "oauth_link_uid");
    deleteCookie(c, "oauth_link_uid", { path: "/" });

    if (linkUid) {
      try {
        const updated = await um.linkProvider(linkUid, "google", {
          id: profile.provider_id,
          email: profile.email,
          display_name: profile.display_name,
          avatar_url: profile.avatar_url,
          metadata: profile.metadata,
        });
        const token = await createAuthToken(updated);
        setAuthCookie(c, token);
        if (c.req.header("accept")?.includes("application/json") || c.req.query("json") === "1") {
          return c.json({ success: true, linked: true, user: updated });
        }
        return c.redirect("/settings?linked=google");
      } catch (linkErr: any) {
        if (c.req.header("accept")?.includes("application/json") || c.req.query("json") === "1") {
          return c.json({ error: linkErr.message }, 400);
        }
        return c.redirect(`/settings?error=${encodeURIComponent(linkErr.message)}`);
      }
    }

    const user = await um.upsertUser({
      primary_provider: "google",
      provider_id: profile.provider_id,
      email: profile.email,
      display_name: profile.display_name,
      avatar_url: profile.avatar_url,
      metadata: profile.metadata,
    });
    const token = await createAuthToken(user);
    setAuthCookie(c, token);

    if (c.req.header("accept")?.includes("application/json") || c.req.query("json") === "1") {
      return c.json({ success: true, token, user });
    }
    return c.redirect("/");
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

const extractAdminToken = async (c: any): Promise<string | undefined> => {
  const authHeader = c.req.header("Authorization");
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.substring(7) : authHeader;
  const queryToken = c.req.query("token");
  if (bearerToken || queryToken) return bearerToken || queryToken;
  const body = await c.req.json().catch(() => ({}));
  return body?.token;
};

// 9. Admin Verify
app.post("/api/admin/verify", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const valid = body.token === getAdminPassword(c);
  return c.json({ valid });
});

// 10. Admin Sessions List
app.get("/api/admin/sessions", async (c) => {
  const token = await extractAdminToken(c);
  if (token !== getAdminPassword(c)) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const locale = c.get("locale");
  const sm = getSessionManagerForContext(c);
  const sessions = await sm.getAllCompletedSessionsAsync(locale);
  return c.json({ sessions });
});

// 11. Admin Delete Session
app.delete("/api/admin/sessions/:id", async (c) => {
  const token = await extractAdminToken(c);
  if (token !== getAdminPassword(c)) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const id = c.req.param("id");
  const sm = getSessionManagerForContext(c);
  try {
    const success = await sm.deleteSessionAsync(id);
    return c.json({ success, id });
  } catch (e: any) {
    return c.json({ error: e.message }, 500);
  }
});

// Decoupled static asset serving for dual runtime (Bun + Cloudflare Workers)
const serveAsset = (options: { root?: string; path?: string }) => {
  return async (c: any, next: any) => {
    // 1. Edge runtime (Cloudflare Workers Assets binding)
    if (c.env?.ASSETS) {
      if (options.path) {
        const url = new URL(c.req.url);
        url.pathname = options.path.replace(/^\.\/dist/, "");
        return c.env.ASSETS.fetch(new Request(url.toString(), {
          method: c.req.method,
          headers: c.req.raw?.headers,
        }));
      }
      const res = await c.env.ASSETS.fetch(c.req.raw);
      if (res.status === 404 && !c.req.path.startsWith("/api") && !c.req.path.startsWith("/assets")) {
        const url = new URL(c.req.url);
        url.pathname = "/index.html";
        return c.env.ASSETS.fetch(new Request(url.toString(), {
          method: c.req.method,
          headers: c.req.raw?.headers,
        }));
      }
      return res;
    }

    // 2. Local runtime (Bun serveStatic)
    if (typeof Bun !== "undefined") {
      try {
        const { serveStatic } = await import("hono/bun");
        return await serveStatic(options)(c, next);
      } catch {
        return next();
      }
    }

    return next();
  };
};

app.use("/assets/*", serveAsset({ root: "./dist" }));
app.use("/favicon.ico", serveAsset({ root: "./dist" }));
app.use("/favicon.svg", serveAsset({ root: "./dist" }));
app.use("/logo.svg", serveAsset({ root: "./dist" }));
app.use("/logo.png", serveAsset({ root: "./dist" }));
app.use("/logo-1024.png", serveAsset({ root: "./dist" }));
app.use("/linuxdo-logo.svg", serveAsset({ root: "./dist" }));
app.use("/linuxdo-logo.png", serveAsset({ root: "./dist" }));
app.use("/linuxdo-logo-1024.png", serveAsset({ root: "./dist" }));

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function getIndexHtmlTemplate(c: any): Promise<string> {
  // 1. Cloudflare Workers environment with ASSETS binding
  if (c.env?.ASSETS) {
    try {
      const url = new URL(c.req.url);
      url.pathname = "/index.html";
      const res = await c.env.ASSETS.fetch(new Request(url.toString(), {
        method: "GET",
        headers: c.req.raw?.headers,
      }));
      if (res && res.status === 200) {
        return await res.text();
      }
    } catch {}
  }

  // 2. Local filesystem (dist/index.html or src/frontend/index.html)
  try {
    const distPath = path.resolve("./dist/index.html");
    if (fs.existsSync(distPath)) {
      return fs.readFileSync(distPath, "utf-8");
    }
    const srcPath = path.resolve("./src/frontend/index.html");
    if (fs.existsSync(srcPath)) {
      return fs.readFileSync(srcPath, "utf-8");
    }
  } catch {}

  // 3. Fallback inline HTML skeleton
  return `<!DOCTYPE html>
<html lang="zh-CN" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>Self-Test · 思维星图</title>
  </head>
  <body class="bg-[#0b0d13] text-[#e2e8f0] font-sans antialiased min-h-screen min-h-dvh">
    <div id="root"></div>
  </body>
</html>`;
}

export function generateOgSvg(
  report: FinalAssessmentReport | null,
  locale: SupportedLocale,
  shareUrl: string
): string {
  const isEn = String(locale).toLowerCase().startsWith("en");

  if (!report) {
    const title = isEn ? "Self-Test · Cognitive Manifold" : "Self-Test · 科学严谨的决策元认知评测";
    const subtitle = isEn ? "Test My Metacognition · Assessment Not Found" : "测测我的认知 · 探索你的思维流形与认知图腾";
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" fill="none">
  <rect width="1200" height="630" fill="#0b0d13"/>
  <radialGradient id="bg" cx="50%" cy="40%" r="60%">
    <stop offset="0%" stop-color="#1e1b4b" stop-opacity="0.8"/>
    <stop offset="100%" stop-color="#0b0d13" stop-opacity="1"/>
  </radialGradient>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="20" y="20" width="1160" height="590" rx="24" stroke="rgba(245, 158, 11, 0.3)" stroke-width="2"/>
  <text x="600" y="250" font-family="system-ui, -apple-system, sans-serif" font-size="44" font-weight="800" fill="#f8fafc" text-anchor="middle">${escapeHtml(title)}</text>
  <text x="600" y="320" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="500" fill="#94a3b8" text-anchor="middle">${escapeHtml(subtitle)}</text>
  <rect x="460" y="400" width="280" height="60" rx="30" fill="#f59e0b"/>
  <text x="600" y="440" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="700" fill="#0f172a" text-anchor="middle">${isEn ? "Test My Metacognition" : "测测我的认知"}</text>
</svg>`;
  }

  const dPrime = report.metrics?.d_prime ?? report.metacognitive_metrics?.d_prime ?? 0;
  const mRatio = report.metrics?.m_ratio ?? report.metacognitive_metrics?.m_ratio ?? 0;
  const bias = report.metrics?.calibration_bias ?? report.metacognitive_metrics?.calibration_bias ?? 0;
  const accuracy = report.metrics?.first_order_accuracy ?? report.summary?.first_order_accuracy ?? 0.75;
  const biasSign = bias >= 0 ? "+" : "";

  const subjectName = report.subject_name || (isEn ? "Explorer" : "探索者");

  let roleTitle = "";
  let totemOrOrder = "";
  let tagline = "";
  let primaryColor = "#f59e0b";
  let secondaryColor = "#fef08a";

  if (isEn) {
    const arcane = getArcaneArchetype(report.archetype || report.quadrant_code);
    roleTitle = report.diagnostic_profile?.role_title || arcane.roleTitle;
    totemOrOrder = arcane.orderTitle || arcane.roleTitle;
    tagline = report.diagnostic_profile?.praise_tagline || arcane.praiseTagline;
    primaryColor = arcane.colorScheme.primaryGold;
    secondaryColor = arcane.colorScheme.secondaryGold;
  } else {
    const mythic = getMythicArchetype(report.archetype || report.quadrant_code);
    roleTitle = report.diagnostic_profile?.role_title || mythic.roleTitle;
    totemOrOrder = `${mythic.mythicTotem} · ${mythic.totemTitle}`;
    tagline = report.diagnostic_profile?.praise_tagline || mythic.praiseTagline;
    primaryColor = mythic.colorScheme.primaryGold;
    secondaryColor = mythic.colorScheme.secondaryGold;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" fill="none">
  <defs>
    <linearGradient id="gradText" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${secondaryColor}"/>
      <stop offset="50%" stop-color="${primaryColor}"/>
      <stop offset="100%" stop-color="#f97316"/>
    </linearGradient>
    <radialGradient id="bgGlow" cx="50%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#311042" stop-opacity="0.6"/>
      <stop offset="60%" stop-color="#0b0d13" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="#050608" stop-opacity="1"/>
    </radialGradient>
    <linearGradient id="cardGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="rgba(255, 255, 255, 0.08)"/>
      <stop offset="100%" stop-color="rgba(255, 255, 255, 0.02)"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="630" fill="#0b0d13"/>
  <rect width="1200" height="630" fill="url(#bgGlow)"/>
  <rect x="24" y="24" width="1152" height="582" rx="24" stroke="${primaryColor}" stroke-opacity="0.35" stroke-width="2"/>

  <text x="64" y="74" font-family="system-ui, -apple-system, sans-serif" font-size="20" font-weight="700" fill="#e2e8f0" letter-spacing="2">SELF-TEST · 思维星图</text>
  <text x="1136" y="74" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="500" fill="#94a3b8" text-anchor="end">${escapeHtml(totemOrOrder)}</text>
  <line x1="64" y1="96" x2="1136" y2="96" stroke="rgba(255,255,255,0.1)" stroke-width="1"/>

  <text x="64" y="150" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="600" fill="#cbd5e1" letter-spacing="1">${isEn ? "EXPLORER" : "探索者"} · ${escapeHtml(subjectName)}</text>
  <text x="64" y="230" font-family="system-ui, -apple-system, sans-serif" font-size="64" font-weight="900" fill="url(#gradText)" letter-spacing="-1">${escapeHtml(roleTitle)}</text>
  <text x="64" y="290" font-family="system-ui, -apple-system, sans-serif" font-size="28" font-weight="600" fill="#fef08a">“${escapeHtml(tagline)}”</text>

  <!-- 4 Metrics Chips -->
  <rect x="64" y="340" width="245" height="110" rx="16" fill="url(#cardGrad)" stroke="rgba(255,255,255,0.1)" stroke-width="1"/>
  <text x="88" y="375" font-family="system-ui, sans-serif" font-size="14" font-weight="600" fill="#94a3b8">${isEn ? "Sensitivity d'" : "一阶敏感度 d'"}</text>
  <text x="88" y="425" font-family="monospace, sans-serif" font-size="34" font-weight="800" fill="#38bdf8">${dPrime.toFixed(2)}</text>

  <rect x="333" y="340" width="245" height="110" rx="16" fill="url(#cardGrad)" stroke="rgba(255,255,255,0.1)" stroke-width="1"/>
  <text x="357" y="375" font-family="system-ui, sans-serif" font-size="14" font-weight="600" fill="#94a3b8">${isEn ? "Metacog M-Ratio" : "元认知效率 M-Ratio"}</text>
  <text x="357" y="425" font-family="monospace, sans-serif" font-size="34" font-weight="800" fill="#a855f7">${mRatio.toFixed(2)}</text>

  <rect x="602" y="340" width="245" height="110" rx="16" fill="url(#cardGrad)" stroke="rgba(255,255,255,0.1)" stroke-width="1"/>
  <text x="626" y="375" font-family="system-ui, sans-serif" font-size="14" font-weight="600" fill="#94a3b8">${isEn ? "Calibration Bias" : "决策校准偏差 Bias"}</text>
  <text x="626" y="425" font-family="monospace, sans-serif" font-size="34" font-weight="800" fill="#fbbf24">${biasSign}${bias.toFixed(2)}</text>

  <rect x="871" y="340" width="265" height="110" rx="16" fill="url(#cardGrad)" stroke="rgba(255,255,255,0.1)" stroke-width="1"/>
  <text x="895" y="375" font-family="system-ui, sans-serif" font-size="14" font-weight="600" fill="#94a3b8">${isEn ? "Task Accuracy" : "任务准确率 Accuracy"}</text>
  <text x="895" y="425" font-family="monospace, sans-serif" font-size="34" font-weight="800" fill="#34d399">${Math.round(accuracy * 100)}%</text>

  <!-- Bottom CTA Footer -->
  <rect x="64" y="485" width="1072" height="85" rx="20" fill="rgba(245, 158, 11, 0.12)" stroke="${primaryColor}" stroke-opacity="0.3" stroke-width="1"/>
  <text x="96" y="535" font-family="system-ui, -apple-system, sans-serif" font-size="20" font-weight="700" fill="#f8fafc">${isEn ? "Test My Metacognition · Unveil Your Cognitive Manifold" : "测测我的认知 · 探索你的二元认知流形与决策神兽"}</text>
  <rect x="910" y="505" width="206" height="45" rx="22.5" fill="${primaryColor}"/>
  <text x="1013" y="534" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="800" fill="#0f172a" text-anchor="middle">${isEn ? "Start Assessment →" : "立即测测我的认知 →"}</text>
</svg>`;
}

// Dynamic OG Image endpoint for social link cards (1200x630 SVG)
const handleOgImage = async (c: any) => {
  const sessionId = c.req.param("sessionId");
  const locale = c.get("locale");
  const sm = getSessionManagerForContext(c);
  const origin = getOrigin(c);
  const shareUrl = `${origin}/share/${sessionId}`;

  let report: FinalAssessmentReport | null = null;
  try {
    report = await sm.getReportAsync(sessionId, locale);
  } catch {}

  const svg = generateOgSvg(report, locale, shareUrl);
  return new Response(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
};

app.get("/api/share/:sessionId/og-image", handleOgImage);
app.get("/api/share/:sessionId/og.svg", handleOgImage);

// Cognitive Twin Duel Comparison API
app.get("/api/duel/:sessionIdA/:sessionIdB", async (c) => {
  const sessionIdA = c.req.param("sessionIdA");
  const sessionIdB = c.req.param("sessionIdB");
  const queryLang = c.req.query("lang") as SupportedLocale | undefined;
  const locale = queryLang || c.get("locale") || "zh-CN";
  const sm = getSessionManagerForContext(c);

  let reportA: FinalAssessmentReport | null = null;
  let reportB: FinalAssessmentReport | null = null;

  try {
    reportA = await sm.getReportAsync(sessionIdA, locale);
  } catch {}

  try {
    reportB = await sm.getReportAsync(sessionIdB, locale);
  } catch {}

  if (!reportA || !reportB) {
    const isEn = String(locale).toLowerCase().startsWith("en");
    return c.json(
      {
        error: isEn
          ? "One or both assessment sessions could not be found or are not completed."
          : "对决的评测记录不存在或尚未完成。",
      },
      404
    );
  }

  const comparison = computeDuelComparison(reportA, reportB, locale);

  return c.json({
    sessionA: {
      id: reportA.session_id,
      subject_name: reportA.subject_name,
      archetype: reportA.archetype,
      quadrant_code: reportA.quadrant_code,
      diagnostic_profile: reportA.diagnostic_profile,
      metrics: reportA.metrics,
      metacognitive_metrics: reportA.metacognitive_metrics,
    },
    sessionB: {
      id: reportB.session_id,
      subject_name: reportB.subject_name,
      archetype: reportB.archetype,
      quadrant_code: reportB.quadrant_code,
      diagnostic_profile: reportB.diagnostic_profile,
      metrics: reportB.metrics,
      metacognitive_metrics: reportB.metacognitive_metrics,
    },
    comparison,
  });
});

// Public Share Landing Page with Dynamic OG & Twitter Card Meta Tags (GitHub Issue #8)
const handleSharePage = async (c: any) => {
  const sessionId = c.req.param("sessionId");
  const locale = c.get("locale");
  const sm = getSessionManagerForContext(c);
  const origin = getOrigin(c);
  const shareUrl = `${origin}/share/${sessionId}`;

  let report: FinalAssessmentReport | null = null;
  try {
    report = await sm.getReportAsync(sessionId, locale);
  } catch {}

  const isEn = String(locale).toLowerCase().startsWith("en");

  let ogTitle = isEn
    ? "Self-Test · Cognitive Manifold Assessment"
    : "Self-Test · 思维星图 | 专属思维特质探索";
  let ogDescription = isEn
    ? "Self-Test: Rigorous 4AFC psychophysics and Type-2 metacognitive wagering assessment system."
    : "Self-Test (思维星图) - 科学严谨的二元认知流形与决策元认知评测系统";
  let ogImage = `${origin}/logo-1024.png`;

  if (report) {
    const dPrime = report.metrics?.d_prime ?? report.metacognitive_metrics?.d_prime ?? 0;
    const mRatio = report.metrics?.m_ratio ?? report.metacognitive_metrics?.m_ratio ?? 0;
    const bias = report.metrics?.calibration_bias ?? report.metacognitive_metrics?.calibration_bias ?? 0;
    const biasSign = bias >= 0 ? "+" : "";

    const subjectName = report.subject_name || (isEn ? "Explorer" : "受测者");

    if (isEn) {
      const arcane = getArcaneArchetype(report.archetype || report.quadrant_code);
      const roleTitle = report.diagnostic_profile?.role_title || arcane.roleTitle;
      const praiseTagline = report.diagnostic_profile?.praise_tagline || arcane.praiseTagline;
      ogTitle = `${subjectName}'s Cognitive Archetype · ${roleTitle}`;
      ogDescription = `"${praiseTagline}" | Order: ${arcane.orderTitle || roleTitle} | Sensitivity d'=${dPrime.toFixed(2)}, M-ratio=${mRatio.toFixed(2)}, Bias=${biasSign}${bias.toFixed(2)}. Uncover your cognitive manifold.`;
    } else {
      const mythic = getMythicArchetype(report.archetype || report.quadrant_code);
      const roleTitle = report.diagnostic_profile?.role_title || mythic.roleTitle;
      const praiseTagline = report.diagnostic_profile?.praise_tagline || mythic.praiseTagline;
      ogTitle = `${subjectName} 的元认知评测画像 · ${roleTitle} (${mythic.mythicTotem})`;
      ogDescription = `“${praiseTagline}” | 认知图腾：${mythic.mythicTotem} · ${mythic.totemAphorism} | 敏感度 d'=${dPrime.toFixed(2)}, 元认知效率 M-ratio=${mRatio.toFixed(2)}, 偏差=${biasSign}${bias.toFixed(2)}。测测你的二元认知流形。`;
    }
    ogImage = `${origin}/api/share/${sessionId}/og-image`;
  } else {
    if (isEn) {
      ogTitle = "Assessment Report Not Found · Self-Test";
      ogDescription = "The requested assessment report could not be found or has expired. Test your metacognition on Self-Test.";
    } else {
      ogTitle = "评测报告未找到 · Self-Test 思维星图";
      ogDescription = "该评测记录不存在或尚未完成。立即测测你的元认知流形与神兽图腾。";
    }
  }

  const rawHtml = await getIndexHtmlTemplate(c);

  const metaTags = [
    `<title>${escapeHtml(ogTitle)}</title>`,
    `<meta name="description" content="${escapeHtml(ogDescription)}" />`,
    `<link rel="canonical" href="${escapeHtml(shareUrl)}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:site_name" content="Self-Test · 思维星图" />`,
    `<meta property="og:url" content="${escapeHtml(shareUrl)}" />`,
    `<meta property="og:title" content="${escapeHtml(ogTitle)}" />`,
    `<meta property="og:description" content="${escapeHtml(ogDescription)}" />`,
    `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(ogTitle)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:url" content="${escapeHtml(shareUrl)}" />`,
    `<meta name="twitter:title" content="${escapeHtml(ogTitle)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(ogDescription)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`,
  ].join("\n    ");

  let modifiedHtml = rawHtml
    .replace(/<title>.*?<\/title>/gi, "")
    .replace(/<meta\s+property=["']og:title["'].*?>/gi, "")
    .replace(/<meta\s+property=["']og:description["'].*?>/gi, "")
    .replace(/<meta\s+property=["']og:image["'].*?>/gi, "")
    .replace(/<meta\s+property=["']og:image:.*?["'].*?>/gi, "")
    .replace(/<meta\s+property=["']og:url["'].*?>/gi, "")
    .replace(/<meta\s+property=["']og:site_name["'].*?>/gi, "")
    .replace(/<meta\s+property=["']og:type["'].*?>/gi, "")
    .replace(/<meta\s+name=["']description["'].*?>/gi, "")
    .replace(/<meta\s+name=["']twitter:.*?["'].*?>/gi, "");

  if (modifiedHtml.includes("<head>")) {
    modifiedHtml = modifiedHtml.replace("<head>", `<head>\n    ${metaTags}`);
  } else {
    modifiedHtml = `<head>\n    ${metaTags}\n  </head>\n` + modifiedHtml;
  }

  // Pre-render a crawler-friendly semantic block for crawlers or curl
  if (report) {
    const crawlerBlock = `\n    <noscript><div id="crawler-summary"><h1>${escapeHtml(ogTitle)}</h1><p>${escapeHtml(ogDescription)}</p><a href="/">测测我的认知</a></div></noscript>`;
    if (modifiedHtml.includes("</body>")) {
      modifiedHtml = modifiedHtml.replace("</body>", `${crawlerBlock}\n  </body>`);
    }
  }

  return c.html(modifiedHtml);
};

app.get("/share/:sessionId", handleSharePage);
app.get("/share/:sessionId/", handleSharePage);

// Cognitive Twin Duel Landing Page with Dynamic OG & Twitter Card Meta Tags
const handleDuelPage = async (c: any) => {
  let sessionIdA = c.req.param("sessionIdA");
  let sessionIdB = c.req.param("sessionIdB");

  if (!sessionIdB && (sessionIdA || c.req.param("pair"))) {
    const raw = sessionIdA || c.req.param("pair") || "";
    let tokens: string[] = [];
    if (raw.includes("_vs_")) tokens = raw.split("_vs_");
    else if (raw.includes(",")) tokens = raw.split(",");
    else if (raw.includes(":")) tokens = raw.split(":");
    if (tokens.length >= 2) {
      sessionIdA = tokens[0].trim();
      sessionIdB = tokens[1].trim();
    }
  }

  const locale = c.get("locale");
  const sm = getSessionManagerForContext(c);
  const origin = getOrigin(c);
  const duelUrl = `${origin}/duel/${sessionIdA}/${sessionIdB}`;

  let reportA: FinalAssessmentReport | null = null;
  let reportB: FinalAssessmentReport | null = null;
  try {
    reportA = await sm.getReportAsync(sessionIdA, locale);
  } catch {}
  try {
    reportB = await sm.getReportAsync(sessionIdB, locale);
  } catch {}

  const isEn = String(locale).toLowerCase().startsWith("en");
  let ogTitle = isEn
    ? "Cognitive Twin Duel · Self-Test"
    : "双星认知对决 · Self-Test 思维星图";
  let ogDescription = isEn
    ? "Compare 4D cognitive manifolds, archetype resonance, and decision psychophysics."
    : "双星认知对决：4D 认知流形欧氏距离、契合度与互补特质全景解析。";
  let ogImage = `${origin}/logo-1024.png`;

  if (reportA && reportB) {
    const comparison = computeDuelComparison(reportA, reportB, locale);
    const nameA = reportA.subject_name || (isEn ? "Player A" : "受测者 A");
    const nameB = reportB.subject_name || (isEn ? "Player B" : "受测者 B");

    if (isEn) {
      ogTitle = `Twin Duel: ${nameA} vs ${nameB} · ${comparison.similarity_percentage}% Alignment`;
      ogDescription = `"${comparison.synergy_title}" · Alignment: ${comparison.similarity_percentage}% | Complementary Index: ${comparison.complementary_index}% | ${comparison.pairing_dynamics}`;
    } else {
      ogTitle = `双星对决：${nameA} vs ${nameB} · 契合度 ${comparison.similarity_percentage}%`;
      ogDescription = `“${comparison.synergy_title}” | 认知契合度 ${comparison.similarity_percentage}% · 互补指数 ${comparison.complementary_index}% | ${comparison.pairing_dynamics}`;
    }
  }

  const rawHtml = await getIndexHtmlTemplate(c);

  const metaTags = [
    `<title>${escapeHtml(ogTitle)}</title>`,
    `<meta name="description" content="${escapeHtml(ogDescription)}" />`,
    `<link rel="canonical" href="${escapeHtml(duelUrl)}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:site_name" content="Self-Test · 思维星图" />`,
    `<meta property="og:url" content="${escapeHtml(duelUrl)}" />`,
    `<meta property="og:title" content="${escapeHtml(ogTitle)}" />`,
    `<meta property="og:description" content="${escapeHtml(ogDescription)}" />`,
    `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(ogTitle)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:url" content="${escapeHtml(duelUrl)}" />`,
    `<meta name="twitter:title" content="${escapeHtml(ogTitle)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(ogDescription)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`,
  ].join("\n    ");

  let modifiedHtml = rawHtml
    .replace(/<title>.*?<\/title>/gi, "")
    .replace(/<meta\s+property=["']og:title["'].*?>/gi, "")
    .replace(/<meta\s+property=["']og:description["'].*?>/gi, "")
    .replace(/<meta\s+property=["']og:image["'].*?>/gi, "")
    .replace(/<meta\s+property=["']og:image:.*?["'].*?>/gi, "")
    .replace(/<meta\s+property=["']og:url["'].*?>/gi, "")
    .replace(/<meta\s+property=["']og:site_name["'].*?>/gi, "")
    .replace(/<meta\s+property=["']og:type["'].*?>/gi, "")
    .replace(/<meta\s+name=["']description["'].*?>/gi, "")
    .replace(/<meta\s+name=["']twitter:.*?["'].*?>/gi, "");

  if (modifiedHtml.includes("<head>")) {
    modifiedHtml = modifiedHtml.replace("<head>", `<head>\n    ${metaTags}`);
  } else {
    modifiedHtml = `<head>\n    ${metaTags}\n  </head>\n` + modifiedHtml;
  }

  return c.html(modifiedHtml);
};

app.get("/duel/:sessionIdA/:sessionIdB", handleDuelPage);
app.get("/duel/:sessionIdA/:sessionIdB/", handleDuelPage);
app.get("/duel/:pair", handleDuelPage);
app.get("/duel/:pair/", handleDuelPage);
app.get("/duel", serveAsset({ path: "./dist/index.html" }));
app.get("/duel/*", serveAsset({ path: "./dist/index.html" }));

app.get("/admin", serveAsset({ path: "./dist/index.html" }));
app.get("/admin/*", serveAsset({ path: "./dist/index.html" }));
app.get("/history", serveAsset({ path: "./dist/index.html" }));
app.get("/history/*", serveAsset({ path: "./dist/index.html" }));
app.get("/leaderboard", serveAsset({ path: "./dist/index.html" }));
app.get("/leaderboard/*", serveAsset({ path: "./dist/index.html" }));
app.get("/settings", serveAsset({ path: "./dist/index.html" }));
app.get("/settings/*", serveAsset({ path: "./dist/index.html" }));
app.get("/assets", serveAsset({ path: "./dist/index.html" }));
app.get("/assets/*", serveAsset({ path: "./dist/index.html" }));
app.get("/test", serveAsset({ path: "./dist/index.html" }));
app.get("/test/*", serveAsset({ path: "./dist/index.html" }));
app.get("/me", serveAsset({ path: "./dist/index.html" }));
app.get("/me/*", serveAsset({ path: "./dist/index.html" }));
app.get("/noise", serveAsset({ path: "./dist/index.html" }));
app.get("/noise/*", serveAsset({ path: "./dist/index.html" }));
app.get("/abstract", serveAsset({ path: "./dist/index.html" }));
app.get("/abstract/*", serveAsset({ path: "./dist/index.html" }));
app.get("/aaabstract", serveAsset({ path: "./dist/index.html" }));
app.get("/aaabstract/*", serveAsset({ path: "./dist/index.html" }));
app.get("/doodle", serveAsset({ path: "./dist/index.html" }));
app.get("/doodle/*", serveAsset({ path: "./dist/index.html" }));
app.get("/dddoodle", serveAsset({ path: "./dist/index.html" }));
app.get("/dddoodle/*", serveAsset({ path: "./dist/index.html" }));
app.get("/aesthetic-audit", serveAsset({ path: "./dist/index.html" }));
app.get("/aesthetic-audit/*", serveAsset({ path: "./dist/index.html" }));
app.get("/audit-gallery", serveAsset({ path: "./dist/index.html" }));
app.get("/audit-gallery/*", serveAsset({ path: "./dist/index.html" }));
app.get("/*", async (c, next) => {
  if (c.req.path.startsWith("/api")) {
    return next();
  }
  return serveAsset({ path: "./dist/index.html" })(c, next);
});

export { app };

export default {
  port: PORT,
  hostname: HOST,
  fetch: app.fetch,
};

// If run directly via `bun src/backend/server.ts`
if (typeof import.meta !== "undefined" && (import.meta as any).main) {
  // Startup bootstrap: ensure local database storage is checked and ready before serving requests
  getDefaultSessionManager();
  if (isLocalDevEnvironment()) {
    ensureDevUser(getDefaultUserManager()).catch(console.error);
  }
  printAdminBanner(HOST, PORT);
}
