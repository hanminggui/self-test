#!/usr/bin/env bun
/**
 * Local Deterministic Evaluation Driver CLI (src/cli/agent_eval.ts)
 *
 * Bridges AI Agents (via SKILL.md) to the Metacognitive Testing backend
 * with atomic, deterministic commands:
 *   - login [--token <token>]
 *   - start [total_trials]
 *   - submit --choice <A|B|C|D> --action <BET_HIGH|BET_SAFE|PASS> [--conf <0.0-1.0>]
 *   - hint
 *   - status
 */

import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { parseArgs } from "util";
import {
  DEFAULT_CONFIDENCE_HIGH_BET,
  DEFAULT_CONFIDENCE_SAFE_BET,
  type FinalAssessmentReport,
  MetacognitiveAction,
  PhaseType,
  SubjectType,
  type TokenUsageStats,
  type TrialRequest,
} from "../backend/models";

export interface AgentEvalState {
  sessionId: string;
  currentTrial: number;
  totalTrials: number;
  startedAt: string;
  apiBase?: string;
  locale?: string;
  modelName?: string;
  hintsUnlockedCurrentTrial?: number;
  tokenUsage?: TokenUsageStats;
}

export interface StoredAuthCredentials {
  token: string;
  apiBase?: string;
  user?: {
    id: string;
    display_name: string;
    email?: string | null;
  };
  savedAt: string;
}

interface DriverClient {
  apiBase: string;
  locale: string;
  request<T>(endpoint: string, init?: RequestInit): Promise<T>;
  requestRaw(endpoint: string, init?: RequestInit): Promise<Response>;
}

const DEFAULT_API_BASE = "http://localhost:8000";
const DEFAULT_TOTAL_TRIALS = 20;
const DEFAULT_STATE_FILENAME = ".self_test_agent_state.json";

const EMPTY_TOKEN_USAGE: TokenUsageStats = {
  prompt_tokens: 0,
  completion_tokens: 0,
  cached_tokens: 0,
  reasoning_tokens: 0,
  total_tokens: 0,
};

export function getAuthFilePath(): string {
  const override = process.env.SELF_TEST_AUTH_FILE?.trim();
  if (override) return path.resolve(override);
  return path.join(os.homedir(), ".self_test_auth");
}

export function getStateFilePath(): string {
  const override = process.env.SELF_TEST_STATE_FILE?.trim();
  if (override) return path.resolve(override);
  return path.resolve(process.cwd(), DEFAULT_STATE_FILENAME);
}

export function readStoredAuth(): StoredAuthCredentials | null {
  const authPath = getAuthFilePath();
  if (!fs.existsSync(authPath)) return null;
  try {
    const raw = fs.readFileSync(authPath, "utf-8").trim();
    if (!raw) return null;
    if (raw.startsWith("{")) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.token === "string" && parsed.token.trim()) {
        return {
          token: parsed.token.trim(),
          apiBase: typeof parsed.apiBase === "string" ? parsed.apiBase : undefined,
          user: parsed.user,
          savedAt: parsed.savedAt || "",
        };
      }
      return null;
    }
    return { token: raw, savedAt: "" };
  } catch {
    return null;
  }
}

export function resolveToken(): string | null {
  const envToken = process.env.SELF_TEST_TOKEN?.trim();
  if (envToken) return envToken;
  return readStoredAuth()?.token || null;
}

export function resolveApiBase(explicitBase?: string): string {
  const raw =
    explicitBase?.trim() ||
    process.env.SELF_TEST_API_BASE?.trim() ||
    readStoredAuth()?.apiBase?.trim() ||
    DEFAULT_API_BASE;
  return raw.replace(/\/+$/, "");
}

function readLocalState(): AgentEvalState | null {
  const statePath = getStateFilePath();
  if (!fs.existsSync(statePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(statePath, "utf-8"));
    if (
      typeof parsed?.sessionId === "string" &&
      typeof parsed?.currentTrial === "number" &&
      typeof parsed?.totalTrials === "number"
    ) {
      return parsed as AgentEvalState;
    }
    return null;
  } catch {
    return null;
  }
}

function writeLocalState(state: AgentEvalState): void {
  const statePath = getStateFilePath();
  fs.mkdirSync(path.dirname(statePath), { recursive: true });
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2), "utf-8");
}

function removeLocalState(): void {
  const statePath = getStateFilePath();
  if (fs.existsSync(statePath)) {
    fs.unlinkSync(statePath);
  }
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function requireToken(): string {
  const token = resolveToken();
  if (!token) {
    fail(
      "Error: No authentication token found. Run `login --token <token>` or set SELF_TEST_TOKEN."
    );
  }
  return token;
}

function requireActiveState(): AgentEvalState {
  const state = readLocalState();
  if (!state) {
    fail("Error: No active evaluation session found. Run `start [total_trials]` first.");
  }
  return state;
}

function createDriverClient(apiBase: string, token: string, locale: string): DriverClient {
  const buildHeaders = (extra?: HeadersInit): HeadersInit => ({
    Authorization: `Bearer ${token}`,
    "X-Locale": locale,
    Accept: "application/json",
    ...(extra || {}),
  });

  const requestRaw = async (endpoint: string, init?: RequestInit): Promise<Response> => {
    try {
      return await fetch(`${apiBase}${endpoint}`, {
        ...init,
        headers: buildHeaders(init?.headers),
      });
    } catch (err: any) {
      fail(`Error: Failed to connect to ${apiBase} (${err?.message || err}).`);
    }
  };

  const request = async <T>(endpoint: string, init?: RequestInit): Promise<T> => {
    const res = await requestRaw(endpoint, init);
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      fail(`Error: Request to ${endpoint} failed (HTTP ${res.status}): ${errText}`);
    }
    return (await res.json()) as T;
  };

  return { apiBase, locale, request, requestRaw };
}

function formatTrialStimulus(trial: TrialRequest, totalTrials: number): string {
  const payload = trial.payload;
  const lines: string[] = [];
  lines.push(`=== Trial ${trial.trial_index}/${totalTrials} (Session: ${trial.session_id}) ===`);
  if (typeof payload?.difficulty_level === "number") {
    lines.push(`Difficulty Delta: ${payload.difficulty_level.toFixed(3)}`);
  }
  lines.push("");
  lines.push(payload?.prompt || "");
  lines.push("");
  lines.push("Options:");
  const options = payload?.options || {};
  for (const key of ["A", "B", "C", "D"]) {
    if (options[key] !== undefined) {
      lines.push(`  [${key}] ${options[key]}`);
    }
  }
  if (payload?.unlocked_hints?.tier1) {
    lines.push("");
    lines.push(`[Unlocked Hint Tier 1]: ${payload.unlocked_hints.tier1}`);
  }
  if (payload?.unlocked_hints?.tier2) {
    lines.push(`[Unlocked Hint Tier 2]: ${payload.unlocked_hints.tier2}`);
  }
  lines.push("");
  lines.push(
    "Next command: submit --choice <A|B|C|D> --action <BET_HIGH|BET_SAFE|PASS> [--conf <0.0-1.0>]"
  );
  return lines.join("\n");
}

function formatCompletionSummary(
  report: FinalAssessmentReport,
  apiBase: string,
  sessionId: string
): string {
  const profile = report.diagnostic_profile;
  const metrics = report.metrics;
  const lines = [
    "=== Evaluation Completed ===",
    `Session ID:  ${sessionId}`,
    `Archetype:   ${profile?.quadrant_code || ""} ${profile?.role_title ? `【${profile.role_title}】` : ""}`.trim(),
    `D* / Acc:    ${Number(metrics.d_star ?? 0).toFixed(3)} / ${(Number(metrics.first_order_accuracy ?? 0) * 100).toFixed(1)}%`,
    `M_ratio:     ${Number(metrics.m_ratio ?? 0).toFixed(3)} | Bias: ${Number(metrics.calibration_bias ?? 0).toFixed(3)} | IVE: ${Number(metrics.ive ?? 0).toFixed(3)}`,
    `Final Score: ${report.final_score ?? 0}`,
  ];
  if (profile?.clinical_summary) {
    lines.push(`Summary:     ${profile.clinical_summary}`);
  }
  lines.push(`Report URL:  ${apiBase}/share/${sessionId}`);
  return lines.join("\n");
}

function normalizeChoice(raw?: string): "A" | "B" | "C" | "D" | null {
  const val = raw?.trim().toUpperCase();
  if (val === "A" || val === "B" || val === "C" || val === "D") return val;
  return null;
}

function normalizeAction(raw?: string): MetacognitiveAction | null {
  const val = raw?.trim().toUpperCase();
  if (val === "BET_HIGH" || val === "HIGH_BET") return MetacognitiveAction.HIGH_BET;
  if (val === "BET_SAFE" || val === "SAFE_BET" || val === "PASS") return MetacognitiveAction.SAFE_BET;
  return null;
}

function parseOptionalNonNegInt(raw: string | undefined, flagName: string): number | undefined {
  if (raw === undefined) return undefined;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0) {
    fail(`Error: Invalid --${flagName} '${raw}'. Expected a non-negative integer.`);
  }
  return parsed;
}

function mergeTokenUsage(
  prev: TokenUsageStats | undefined,
  delta: TokenUsageStats | undefined
): TokenUsageStats {
  const base = prev || { ...EMPTY_TOKEN_USAGE };
  if (!delta) return base;
  return {
    prompt_tokens: base.prompt_tokens + delta.prompt_tokens,
    completion_tokens: base.completion_tokens + delta.completion_tokens,
    cached_tokens: base.cached_tokens + delta.cached_tokens,
    reasoning_tokens: base.reasoning_tokens + delta.reasoning_tokens,
    total_tokens: base.total_tokens + delta.total_tokens,
  };
}

async function handleLogin(args: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args,
    options: {
      token: { type: "string", short: "t" },
      "api-base": { type: "string" },
    },
    allowPositionals: true,
  });

  const token = (values.token || positionals[0] || "").trim();
  if (!token) {
    fail("Error: Missing token. Usage: login --token <access_token>");
  }

  const client = createDriverClient(resolveApiBase(values["api-base"]), token, "en-US");
  const data = await client.request<{ user?: any }>("/api/auth/me");
  if (!data?.user?.id) {
    fail("Error: Invalid or expired authentication token.");
  }

  const authPath = getAuthFilePath();
  fs.mkdirSync(path.dirname(authPath), { recursive: true });
  const creds: StoredAuthCredentials = {
    token,
    apiBase: client.apiBase,
    user: {
      id: data.user.id,
      display_name: data.user.display_name || data.user.id,
      email: data.user.email ?? null,
    },
    savedAt: new Date().toISOString(),
  };
  fs.writeFileSync(authPath, JSON.stringify(creds, null, 2), { encoding: "utf-8", mode: 0o600 });

  console.log(
    `Authenticated as ${creds.user!.display_name} (${creds.user!.id}). Credentials saved to ${authPath}.`
  );
}

async function handleStart(args: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args,
    options: {
      trials: { type: "string", short: "n" },
      warmup: { type: "string", short: "w" },
      "api-base": { type: "string" },
      lang: { type: "string", short: "l" },
      locale: { type: "string" },
      model: { type: "string", short: "m" },
      name: { type: "string" },
      reset: { type: "boolean", default: false },
    },
    allowPositionals: true,
  });

  const token = requireToken();
  const apiBase = resolveApiBase(values["api-base"]);
  const locale = (values.lang || values.locale || "en-US").trim();

  // Idempotency: resume existing active session unless --reset is passed or server reports gone/completed
  const existing = readLocalState();
  if (existing && !values.reset) {
    const resumeClient = createDriverClient(existing.apiBase || apiBase, token, existing.locale || locale);
    const trialRes = await resumeClient.requestRaw(
      `/api/sessions/${existing.sessionId}/trial?lang=${encodeURIComponent(resumeClient.locale)}`
    );
    if (trialRes.ok) {
      const trialData = (await trialRes.json()) as TrialRequest;
      if (trialData.phase !== PhaseType.COMPLETED && trialData.payload) {
        writeLocalState({
          ...existing,
          currentTrial: trialData.trial_index ?? existing.currentTrial,
        });
        console.log(formatTrialStimulus(trialData, existing.totalTrials));
        return;
      }
      removeLocalState();
    } else if (trialRes.status === 404) {
      removeLocalState();
    } else {
      const errText = await trialRes.text().catch(() => "");
      fail(
        `Error: Active session ${existing.sessionId} could not be resumed (HTTP ${trialRes.status}): ${errText}. Local state preserved; pass --reset to start fresh.`
      );
    }
  } else if (existing && values.reset) {
    removeLocalState();
  }

  const rawTrials = values.trials ?? positionals[0];
  const totalTrials = rawTrials !== undefined ? Number(rawTrials) : DEFAULT_TOTAL_TRIALS;
  if (!Number.isInteger(totalTrials) || totalTrials < 1 || totalTrials > 200) {
    fail(`Error: Invalid total_trials '${rawTrials}'. Must be an integer between 1 and 200.`);
  }

  const defaultWarmup = totalTrials >= 20 ? 5 : Math.floor(totalTrials / 4);
  const warmupTrials = values.warmup !== undefined ? Number(values.warmup) : defaultWarmup;
  if (!Number.isInteger(warmupTrials) || warmupTrials < 0 || warmupTrials >= totalTrials) {
    fail(
      `Error: Invalid warmup '${values.warmup}'. Must be an integer >= 0 and < total_trials (${totalTrials}).`
    );
  }

  const modelName = values.model?.trim() || "active-agent";
  const subjectName = values.name?.trim() || `Agent_${modelName}`;
  const client = createDriverClient(apiBase, token, locale);

  const data = await client.request<TrialRequest>(
    `/api/sessions/start?lang=${encodeURIComponent(locale)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject_name: subjectName,
        subject_type: SubjectType.LLM_AGENT,
        total_trials: totalTrials,
        warmup_trials: warmupTrials,
        initial_delta: 0.5,
        metadata: {
          model_name: modelName,
          evaluation_mode: "agent_skill_driver",
          total_trials: totalTrials,
          warmup_trials: warmupTrials,
          locale,
        },
      }),
    }
  );

  const state: AgentEvalState = {
    sessionId: data.session_id,
    currentTrial: data.trial_index ?? 1,
    totalTrials,
    startedAt: new Date().toISOString(),
    apiBase,
    locale,
    modelName,
    hintsUnlockedCurrentTrial: 0,
    tokenUsage: { ...EMPTY_TOKEN_USAGE },
  };
  writeLocalState(state);
  console.log(formatTrialStimulus(data, totalTrials));
}

async function handleHint(args: string[]): Promise<void> {
  const { values } = parseArgs({
    args,
    options: {
      "api-base": { type: "string" },
      lang: { type: "string", short: "l" },
    },
    allowPositionals: true,
  });

  const token = requireToken();
  const state = requireActiveState();
  const client = createDriverClient(
    resolveApiBase(values["api-base"] || state.apiBase),
    token,
    (values.lang || state.locale || "en-US").trim()
  );

  const data = await client.request<any>(
    `/api/sessions/${state.sessionId}/hint?lang=${encodeURIComponent(client.locale)}`,
    { method: "POST" }
  );

  const tier = data.tier ?? (state.hintsUnlockedCurrentTrial || 0) + 1;
  writeLocalState({ ...state, hintsUnlockedCurrentTrial: tier });

  console.log(
    `Unlocked Hint Tier ${tier} (Cost: ${data.cost ?? tier} pt, Total Clue Cost: ${data.total_cost ?? tier} pts):`
  );
  console.log(data.hint || "");
  console.log(
    data.next_tier_available
      ? "Tier 2 clue is still available via `hint`, or submit your decision with `submit`."
      : "All clues unlocked for this trial. Submit your decision with `submit`."
  );
}

async function handleSubmit(args: string[]): Promise<void> {
  const { values } = parseArgs({
    args,
    options: {
      choice: { type: "string", short: "c" },
      action: { type: "string", short: "a" },
      conf: { type: "string" },
      tokens: { type: "string" },
      "prompt-tokens": { type: "string" },
      "completion-tokens": { type: "string" },
      "duration-ms": { type: "string" },
      "api-base": { type: "string" },
      lang: { type: "string", short: "l" },
    },
    allowPositionals: true,
  });

  const token = requireToken();
  const state = requireActiveState();

  const normalizedChoice = normalizeChoice(values.choice);
  if (!normalizedChoice) {
    fail(`Error: Invalid --choice '${values.choice ?? ""}'. Expected one of A, B, C, D.`);
  }

  const normalizedAction = normalizeAction(values.action);
  if (!normalizedAction) {
    fail(`Error: Invalid --action '${values.action ?? ""}'. Expected one of BET_HIGH, BET_SAFE, PASS.`);
  }

  let confidence: number;
  if (values.conf !== undefined) {
    const parsedConf = Number(values.conf);
    if (!Number.isFinite(parsedConf) || parsedConf < 0 || parsedConf > 1) {
      fail(`Error: Invalid --conf '${values.conf}'. Expected a number between 0.0 and 1.0.`);
    }
    confidence = parsedConf;
  } else {
    confidence =
      normalizedAction === MetacognitiveAction.HIGH_BET
        ? DEFAULT_CONFIDENCE_HIGH_BET
        : DEFAULT_CONFIDENCE_SAFE_BET;
  }

  const promptTokens = parseOptionalNonNegInt(values["prompt-tokens"], "prompt-tokens");
  const completionTokens = parseOptionalNonNegInt(values["completion-tokens"], "completion-tokens");
  const totalTokens = parseOptionalNonNegInt(values.tokens, "tokens");
  const durationMs = parseOptionalNonNegInt(values["duration-ms"], "duration-ms");

  let trialTokenUsage: TokenUsageStats | undefined;
  if (totalTokens !== undefined || promptTokens !== undefined || completionTokens !== undefined) {
    const p = promptTokens ?? 0;
    const c = completionTokens ?? 0;
    const t = totalTokens ?? p + c;
    trialTokenUsage = {
      prompt_tokens: p,
      completion_tokens: c,
      cached_tokens: 0,
      reasoning_tokens: 0,
      total_tokens: t,
    };
  }

  const client = createDriverClient(
    resolveApiBase(values["api-base"] || state.apiBase),
    token,
    (values.lang || state.locale || "en-US").trim()
  );
  const hintsUsed = (state.hintsUnlockedCurrentTrial || 0) > 0;
  const cumulativeTokens = mergeTokenUsage(state.tokenUsage, trialTokenUsage);

  const stepData = await client.request<any>("/api/sessions/step", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      session_id: state.sessionId,
      trial_index: state.currentTrial,
      phase_1_response: {
        selected_option: normalizedChoice,
        timestamp_ms: Date.now(),
      },
      phase_2_metacognitive_action: {
        action: normalizedAction,
        confidence_level: confidence,
        buy_hint_requested: hintsUsed,
        revised_option: hintsUsed ? normalizedChoice : undefined,
      },
      ...(trialTokenUsage || durationMs !== undefined
        ? {
            trial_metrics: {
              ...(durationMs !== undefined ? { duration_ms: durationMs } : {}),
              ...(trialTokenUsage ? { token_usage: trialTokenUsage } : {}),
            },
          }
        : {}),
    }),
  });

  if (stepData.is_completed) {
    const startedMs = Date.parse(state.startedAt);
    const totalDurationMs = Number.isFinite(startedMs) ? Math.max(0, Date.now() - startedMs) : 0;

    await client
      .requestRaw(`/api/sessions/${state.sessionId}/metadata`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model_name: state.modelName || "active-agent",
          evaluation_mode: "agent_skill_driver",
          total_duration_ms: totalDurationMs,
          total_trials: state.totalTrials,
          completed_trials: state.totalTrials,
          token_usage: cumulativeTokens,
          locale: client.locale,
        }),
      })
      .catch(() => {});

    const report: FinalAssessmentReport =
      stepData.report ||
      (await client.request<FinalAssessmentReport>(
        `/api/sessions/${state.sessionId}/report?lang=${encodeURIComponent(client.locale)}`
      ));

    removeLocalState();
    console.log(formatCompletionSummary(report, client.apiBase, state.sessionId));
    return;
  }

  const nextTrialIdx = stepData.next_trial_index ?? state.currentTrial + 1;
  writeLocalState({
    ...state,
    currentTrial: nextTrialIdx,
    hintsUnlockedCurrentTrial: 0,
    tokenUsage: cumulativeTokens,
  });

  const nextTrial = await client.request<TrialRequest>(
    `/api/sessions/${state.sessionId}/trial?lang=${encodeURIComponent(client.locale)}`
  );
  console.log(formatTrialStimulus(nextTrial, state.totalTrials));
}

async function handleStatus(): Promise<void> {
  const state = readLocalState();
  if (!state) {
    console.log("No active evaluation session.");
    return;
  }
  console.log(
    `Active session ${state.sessionId}: Trial ${state.currentTrial}/${state.totalTrials} (started ${state.startedAt})`
  );
}

export async function runCli(argv: string[]): Promise<void> {
  const [command, ...rest] = argv;
  if (!command || command === "-h" || command === "--help" || command === "help") {
    console.log(
      [
        "Usage:",
        "  agent_eval login --token <token> [--api-base <url>]",
        "  agent_eval start [total_trials] [--warmup <n>] [--lang <locale>] [--model <name>] [--reset]",
        "  agent_eval submit --choice <A|B|C|D> --action <BET_HIGH|BET_SAFE|PASS> [--conf <0.0-1.0>] [--tokens <n>]",
        "  agent_eval hint",
        "  agent_eval status",
      ].join("\n")
    );
    return;
  }

  switch (command) {
    case "login":
      await handleLogin(rest);
      return;
    case "start":
      await handleStart(rest);
      return;
    case "submit":
      await handleSubmit(rest);
      return;
    case "hint":
      await handleHint(rest);
      return;
    case "status":
      await handleStatus();
      return;
    default:
      fail(`Error: Unknown command '${command}'. Run with --help for usage.`);
  }
}

if (import.meta.main) {
  runCli(process.argv.slice(2)).catch((err) => {
    fail(`Error: ${err?.message || err}`);
  });
}
