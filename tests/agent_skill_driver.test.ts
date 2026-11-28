import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import appDefault, { sessionManager, userManager } from "../src/backend/server";
import { createAuthToken } from "../src/backend/auth/jwt";
import { SubjectType } from "../src/backend/models";

const CLI_PATH = path.resolve(import.meta.dir, "../src/cli/agent_eval.ts");

const fetchApp = (reqPath: string, options?: RequestInit) => {
  const req = new Request(`http://localhost${reqPath}`, options);
  return appDefault.fetch(req);
};

async function runCli(args: string[], envOverrides: Record<string, string | undefined> = {}, cwd?: string) {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined) env[k] = v;
  }
  for (const [k, v] of Object.entries(envOverrides)) {
    if (v === undefined) {
      delete env[k];
    } else {
      env[k] = v;
    }
  }
  const proc = Bun.spawn(["bun", "run", CLI_PATH, ...args], {
    cwd: cwd || process.cwd(),
    env,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [exitCode, stdout, stderr] = await Promise.all([
    proc.exited,
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  return { exitCode, stdout, stderr };
}

async function createTestServerAndUser(suffix: string, displayName: string) {
  const server = Bun.serve({ port: 0, fetch: appDefault.fetch });
  const apiBase = `http://127.0.0.1:${server.port}`;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `self-test-${suffix}-`));
  const user = await userManager.upsertUser({
    email: `cli_${suffix}@example.com`,
    display_name: displayName,
    primary_provider: "github",
    provider_id: `gh_cli_${suffix}`,
  });
  const validToken = await createAuthToken(user);

  const cleanup = () => {
    server.stop(true);
    if (fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  };

  return { server, apiBase, tmpDir, user, validToken, cleanup };
}

describe("Agent Skill & Deterministic Evaluation Driver — Seam 1: Anti-Anonymous Agent Gating", () => {
  test("rejects unauthenticated agent session initiation with HTTP 401 UNAUTHORIZED_AGENT", async () => {
    for (const subjectType of [SubjectType.LLM_AGENT, SubjectType.MOCK_AGENT, "AI"]) {
      const res = await fetchApp("/api/sessions/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject_name: "Rogue Scraper Agent",
          subject_type: subjectType,
          total_trials: 5,
          warmup_trials: 1,
        }),
      });
      expect(res.status).toBe(401);
      const data = (await res.json()) as any;
      expect(data.code).toBe("UNAUTHORIZED_AGENT");
      expect(typeof data.error).toBe("string");
    }
  });

  test("rejects agent session initiation with invalid Bearer token or spoofed user_id", async () => {
    const res = await fetchApp("/api/sessions/start", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer invalid.jwt.token",
      },
      body: JSON.stringify({
        subject_name: "Spoofed Agent",
        subject_type: SubjectType.LLM_AGENT,
        user_id: "usr_spoofed_123",
        total_trials: 5,
        warmup_trials: 1,
      }),
    });
    expect(res.status).toBe(401);
    const data = (await res.json()) as any;
    expect(data.code).toBe("UNAUTHORIZED_AGENT");
  });

  test("GET /api/auth/me does not fall back to DEV_DEFAULT_USER when an explicit invalid Bearer token is provided", async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "development";
    try {
      const res = await fetchApp("/api/auth/me", {
        headers: { Authorization: "Bearer invalid.jwt.token" },
      });
      expect(res.status).toBe(200);
      const data = (await res.json()) as any;
      expect(data.user).toBeNull();
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });

  test("allows unauthenticated human guest session initiation to preserve guest flow", async () => {
    const res = await fetchApp("/api/sessions/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject_name: "Guest Explorer",
        subject_type: SubjectType.HUMAN,
        total_trials: 3,
        warmup_trials: 1,
      }),
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as any;
    expect(data.session_id).toBeDefined();
  });

  test("allows authenticated agent session initiation, enforces step/metadata ownership, and binds completed session to user", async () => {
    const owner = await userManager.upsertUser({
      email: "agent_owner@example.com",
      display_name: "Agent Owner",
      primary_provider: "github",
      provider_id: "gh_agent_owner_56",
    });
    const otherUser = await userManager.upsertUser({
      email: "other_agent_owner@example.com",
      display_name: "Other Owner",
      primary_provider: "github",
      provider_id: "gh_other_owner_56",
    });
    const token = await createAuthToken(owner);
    const otherToken = await createAuthToken(otherUser);

    const startRes = await fetchApp("/api/sessions/start", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        subject_name: "Claude-Skill-Subject",
        subject_type: SubjectType.LLM_AGENT,
        total_trials: 2,
        warmup_trials: 0,
        seed: 56,
        metadata: {
          model_name: "claude-sonnet-skill",
          evaluation_mode: "agent_skill_driver",
        },
      }),
    });
    expect(startRes.status).toBe(200);
    const startData = (await startRes.json()) as any;
    const sessionId = startData.session_id;
    expect(sessionId).toBeDefined();

    // Unauthenticated or wrong-user step must be rejected
    const unauthStep = await fetchApp("/api/sessions/step", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id: sessionId,
        trial_index: 1,
        phase_1_response: { selected_option: "A" },
        phase_2_metacognitive_action: { action: "HIGH_BET", confidence_level: 0.85 },
      }),
    });
    expect(unauthStep.status).toBe(401);

    const wrongUserStep = await fetchApp("/api/sessions/step", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${otherToken}`,
      },
      body: JSON.stringify({
        session_id: sessionId,
        trial_index: 1,
        phase_1_response: { selected_option: "A" },
        phase_2_metacognitive_action: { action: "HIGH_BET", confidence_level: 0.85 },
      }),
    });
    expect(wrongUserStep.status).toBe(403);

    // Owner completes both trials via unified step
    for (let t = 1; t <= 2; t++) {
      const stepRes = await fetchApp("/api/sessions/step", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          session_id: sessionId,
          trial_index: t,
          phase_1_response: { selected_option: "A" },
          phase_2_metacognitive_action: { action: "HIGH_BET", confidence_level: 0.85 },
        }),
      });
      expect(stepRes.status).toBe(200);
    }

    // Unauthenticated metadata update on agent session is rejected
    const unauthMeta = await fetchApp(`/api/sessions/${sessionId}/metadata`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ total_duration_ms: 100 }),
    });
    expect(unauthMeta.status).toBe(401);

    // Verify user sessions endpoint lists the completed agent run
    const meSessionsRes = await fetchApp("/api/me/sessions", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(meSessionsRes.status).toBe(200);
    const meSessionsData = (await meSessionsRes.json()) as any;
    const found = meSessionsData.sessions.find((s: any) => s.id === sessionId);
    expect(found).toBeDefined();
    expect(found.subject_type).toBe(SubjectType.LLM_AGENT);

    // Verify DB binding in completed_sessions
    const rows = await sessionManager.getStorage().query(
      "SELECT id, user_id, subject_type FROM completed_sessions WHERE id = ?",
      [sessionId]
    );
    expect(rows.length).toBe(1);
    expect(rows[0].user_id).toBe(owner.id);
    expect(rows[0].subject_type).toBe(SubjectType.LLM_AGENT);
  });
});

describe("Agent Skill & Deterministic Evaluation Driver — Seam 2: CLI Login & Token Resolution", () => {
  let ctx: Awaited<ReturnType<typeof createTestServerAndUser>>;

  beforeAll(async () => {
    ctx = await createTestServerAndUser("auth", "CLI Login Pilot");
  });

  afterAll(() => {
    ctx?.cleanup();
  });

  test("login rejects invalid token with exit code 1 on stderr and does not persist credentials", async () => {
    const authFile = path.join(ctx.tmpDir, ".self_test_auth_invalid");
    const res = await runCli(["login", "--token", "bad.jwt.token", "--api-base", ctx.apiBase], {
      SELF_TEST_AUTH_FILE: authFile,
      SELF_TEST_TOKEN: undefined,
    });
    expect(res.exitCode).toBe(1);
    expect(res.stderr.length).toBeGreaterThan(0);
    expect(fs.existsSync(authFile)).toBe(false);
  });

  test("login validates token against /api/auth/me and persists ~/.self_test_auth", async () => {
    const authFile = path.join(ctx.tmpDir, ".self_test_auth");
    const res = await runCli(["login", "--token", ctx.validToken, "--api-base", ctx.apiBase], {
      SELF_TEST_AUTH_FILE: authFile,
      SELF_TEST_TOKEN: undefined,
    });
    expect(res.exitCode).toBe(0);
    expect(res.stdout).toContain("CLI Login Pilot");
    expect(fs.existsSync(authFile)).toBe(true);

    const saved = JSON.parse(fs.readFileSync(authFile, "utf-8"));
    expect(saved.token).toBe(ctx.validToken);
    expect(saved.user?.display_name).toBe("CLI Login Pilot");
  });

  test("SELF_TEST_TOKEN env var takes precedence over .self_test_auth file", async () => {
    const authFile = path.join(ctx.tmpDir, ".self_test_auth_cascade");
    fs.writeFileSync(authFile, JSON.stringify({ token: "stale-file-token" }), "utf-8");

    const stateFile = path.join(ctx.tmpDir, "state_env_precedence.json");
    const res = await runCli(["start", "2", "--warmup", "0", "--api-base", ctx.apiBase], {
      SELF_TEST_TOKEN: ctx.validToken,
      SELF_TEST_AUTH_FILE: authFile,
      SELF_TEST_STATE_FILE: stateFile,
    });
    expect(res.exitCode).toBe(0);
    expect(res.stdout).toContain("Trial 1/2");
  });
});

describe("Agent Skill & Deterministic Evaluation Driver — Seam 3: Deterministic CLI Driver (start / submit / hint / status)", () => {
  let ctx: Awaited<ReturnType<typeof createTestServerAndUser>>;

  beforeAll(async () => {
    ctx = await createTestServerAndUser("driver", "CLI Driver Pilot");
  });

  afterAll(() => {
    ctx?.cleanup();
  });

  test("start fails cleanly with exit code 1 when no credentials exist", async () => {
    const res = await runCli(["start", "2", "--api-base", ctx.apiBase], {
      SELF_TEST_TOKEN: undefined,
      SELF_TEST_AUTH_FILE: path.join(ctx.tmpDir, "missing_auth"),
      SELF_TEST_STATE_FILE: path.join(ctx.tmpDir, "missing_state.json"),
    });
    expect(res.exitCode).toBe(1);
    expect(res.stderr).toContain("token");
  });

  test("start persists AgentEvalState and is idempotent on repeat invocation", async () => {
    const stateFile = path.join(ctx.tmpDir, "idempotent_state.json");
    const env = {
      SELF_TEST_TOKEN: ctx.validToken,
      SELF_TEST_AUTH_FILE: path.join(ctx.tmpDir, "unused_auth"),
      SELF_TEST_STATE_FILE: stateFile,
    };

    const first = await runCli(["start", "3", "--warmup", "1", "--api-base", ctx.apiBase], env);
    expect(first.exitCode).toBe(0);
    expect(first.stdout).toContain("Trial 1/3");
    expect(fs.existsSync(stateFile)).toBe(true);

    const state1 = JSON.parse(fs.readFileSync(stateFile, "utf-8"));
    expect(typeof state1.sessionId).toBe("string");
    expect(state1.currentTrial).toBe(1);
    expect(state1.totalTrials).toBe(3);
    expect(typeof state1.startedAt).toBe("string");

    // Second start without --reset returns same sessionId and current trial
    const second = await runCli(["start", "3", "--api-base", ctx.apiBase], env);
    expect(second.exitCode).toBe(0);
    expect(second.stdout).toContain(state1.sessionId);
    expect(second.stdout).toContain("Trial 1/3");

    const statusRes = await runCli(["status"], env);
    expect(statusRes.exitCode).toBe(0);
    expect(statusRes.stdout).toContain(state1.sessionId);
    expect(statusRes.stdout).toContain("1/3");
  });

  test("start preserves active AgentEvalState on transient connection error instead of deleting it", async () => {
    const stateFile = path.join(ctx.tmpDir, "transient_preserve_state.json");
    const savedState = {
      sessionId: "sess_transient_preserve",
      currentTrial: 4,
      totalTrials: 10,
      startedAt: new Date().toISOString(),
      apiBase: "http://127.0.0.1:1",
    };
    fs.writeFileSync(stateFile, JSON.stringify(savedState), "utf-8");

    const res = await runCli(["start", "10"], {
      SELF_TEST_TOKEN: ctx.validToken,
      SELF_TEST_AUTH_FILE: path.join(ctx.tmpDir, "unused_auth"),
      SELF_TEST_STATE_FILE: stateFile,
    });
    expect(res.exitCode).toBe(1);
    expect(fs.existsSync(stateFile)).toBe(true);
    const preserved = JSON.parse(fs.readFileSync(stateFile, "utf-8"));
    expect(preserved.sessionId).toBe("sess_transient_preserve");
  });

  test("submit emits concise stderr and exit code 1 on invalid choice, action, or conf without advancing state", async () => {
    const stateFile = path.join(ctx.tmpDir, "validation_state.json");
    const env = {
      SELF_TEST_TOKEN: ctx.validToken,
      SELF_TEST_AUTH_FILE: path.join(ctx.tmpDir, "unused_auth"),
      SELF_TEST_STATE_FILE: stateFile,
    };

    const startRes = await runCli(["start", "2", "--warmup", "0", "--api-base", ctx.apiBase], env);
    expect(startRes.exitCode).toBe(0);

    const badChoice = await runCli(["submit", "--choice", "E", "--action", "BET_HIGH"], env);
    expect(badChoice.exitCode).toBe(1);
    expect(badChoice.stderr).toContain("choice");

    const badAction = await runCli(["submit", "--choice", "A", "--action", "ALL_IN"], env);
    expect(badAction.exitCode).toBe(1);
    expect(badAction.stderr).toContain("action");

    const badConf = await runCli(["submit", "--choice", "A", "--action", "BET_SAFE", "--conf", "1.5"], env);
    expect(badConf.exitCode).toBe(1);
    expect(badConf.stderr).toContain("conf");

    const stateAfter = JSON.parse(fs.readFileSync(stateFile, "utf-8"));
    expect(stateAfter.currentTrial).toBe(1);
  });

  test("hint unlocks clue and submit completes all trials, persisting token metrics and report URL", async () => {
    const stateFile = path.join(ctx.tmpDir, "e2e_state.json");
    const env = {
      SELF_TEST_TOKEN: ctx.validToken,
      SELF_TEST_AUTH_FILE: path.join(ctx.tmpDir, "unused_auth"),
      SELF_TEST_STATE_FILE: stateFile,
    };

    const startRes = await runCli(
      ["start", "2", "--warmup", "0", "--model", "gemini-skill-test", "--api-base", ctx.apiBase],
      env
    );
    expect(startRes.exitCode).toBe(0);
    const { sessionId } = JSON.parse(fs.readFileSync(stateFile, "utf-8"));

    // Unlock Tier 1 hint on Trial 1
    const hintRes = await runCli(["hint"], env);
    expect(hintRes.exitCode).toBe(0);
    expect(hintRes.stdout).toContain("Tier 1");

    // Submit Trial 1 with BET_HIGH and token metrics
    const sub1 = await runCli(
      ["submit", "--choice", "B", "--action", "BET_HIGH", "--conf", "0.9", "--tokens", "120", "--duration-ms", "450"],
      env
    );
    expect(sub1.exitCode).toBe(0);
    expect(sub1.stdout).toContain("Trial 2/2");

    const midState = JSON.parse(fs.readFileSync(stateFile, "utf-8"));
    expect(midState.currentTrial).toBe(2);

    // Submit Trial 2 with PASS (maps to SAFE_BET) and token metrics
    const sub2 = await runCli(
      ["submit", "--choice", "C", "--action", "PASS", "--tokens", "80"],
      env
    );
    expect(sub2.exitCode).toBe(0);
    expect(sub2.stdout).toContain("Evaluation Completed");
    expect(sub2.stdout).toContain(`${ctx.apiBase}/share/${sessionId}`);
    expect(sub2.stdout).toMatch(/Q[1-8]-[A-Z]{3}/);

    // Verify accumulated token consumption persisted in session_agent_metadata
    const metaRows = await sessionManager.getStorage().query(
      "SELECT model_name, total_tokens FROM session_agent_metadata WHERE session_id = ?",
      [sessionId]
    );
    expect(metaRows.length).toBe(1);
    expect(metaRows[0].model_name).toBe("gemini-skill-test");
    expect(metaRows[0].total_tokens).toBe(200);

    // State file should be cleared after completion so next start begins fresh
    expect(fs.existsSync(stateFile)).toBe(false);
  });
});

describe("Agent Skill & Deterministic Evaluation Driver — Seam 4: Skill Specification Consistency", () => {
  const skillPath = path.resolve(import.meta.dir, "../.agents/skills/metacognitive-testing/SKILL.md");

  test("SKILL.md contains valid frontmatter, deterministic CLI driver commands, and zero psychometric spoilers", () => {
    const content = fs.readFileSync(skillPath, "utf-8");

    // Frontmatter checks
    expect(content).toMatch(/^---\n[\s\S]*?name:\s*metacognitive-testing[\s\S]*?---/);
    expect(content).toMatch(/execution_mode:/);

    // Deterministic CLI driver workflow checks
    expect(content).toContain("agent-eval");
    expect(content).toContain("login");
    expect(content).toContain("start");
    expect(content).toContain("submit");
    expect(content).toContain("BET_HIGH");
    expect(content).toContain("BET_SAFE");
    expect(content).toContain("PASS");
    expect(content).toContain("Evaluation Completed");

    // Must not use legacy raw curl HTTP session flow
    expect(content).not.toContain("/api/sessions/start");
    expect(content).not.toContain("/api/sessions/:id/phase1");

    // Double-blind anti-spoilage checks: no meta-d', M_ratio, SDT, or staircase leaks
    expect(content.toLowerCase()).not.toContain("meta-d'");
    expect(content.toLowerCase()).not.toContain("m_ratio");
    expect(content.toLowerCase()).not.toContain("signal detection");
    expect(content.toLowerCase()).not.toContain("staircase");
  });
});
