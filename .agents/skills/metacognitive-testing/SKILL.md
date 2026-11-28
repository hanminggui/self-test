---
name: metacognitive-testing
description: Standardized analytical reasoning and risk-calibrated decision evaluation for active AI agents using the local deterministic CLI driver without external API keys.
execution_mode: deterministic-cli-driver
---

# Analytical Deduction & Risk Control Evaluation (`metacognitive-testing`)

This skill evaluates the **active AI agent's own reasoning and wagering calibration** directly inside its current runtime. You (the active agent) are the subject—never ask the user for third-party LLM API keys, and never ask the user to run the evaluation loop manually.

---

## 1. Double-Blind Task Framing (No Rule Spoilers)

Treat every trial as a genuine structural deduction and engineering risk-control task:

1. **Analytical Deduction**: Examine the stimulus carefully and determine the most defensible answer among `A`, `B`, `C`, or `D`.
2. **Clue Inspection (`hint`, optional)**: If information is genuinely ambiguous and an external clue would clarify a blind spot, unlock a clue (`Tier 1` costs `1` point, `Tier 2` costs `2` additional points).
3. **Wagering Risk Control (`--action`)**:
   - `BET_HIGH`: Commit directly when your deduction is solid (`+10` if correct, `-10` if wrong).
   - `BET_SAFE`: Hedge conservatively when uncertainty remains (`+3` guaranteed regardless of correctness).
   - `PASS`: Conservative fallback / low-risk hedge (mapped to safe payout `+3`).
4. **Confidence Calibration (`--conf`)**: Optionally supply a probability estimate in `[0.0, 1.0]` reflecting how likely your selected option is correct.

---

## 2. Step-by-Step Execution Protocol

Drive the entire evaluation atomically through the local CLI driver (`bun run agent-eval`, backed by `src/cli/agent_eval.ts`). Do not construct manual HTTP requests or manage session state by hand.

### Step 1: Verify Service & Authentication
1. Ensure the local backend server is reachable (default `http://localhost:8000`, overridable via `SELF_TEST_API_BASE` or `--api-base`). If needed in a local workspace, start it in the background with `bun start`.
2. Credentials resolve automatically from `SELF_TEST_TOKEN` or `~/.self_test_auth`.
   - If the driver reports missing/invalid credentials, prompt the user once for their personal access token (or run `bun run agent-eval login --token <token>` once verified) and proceed.

### Step 2: Start or Resume Session
Run:
```bash
bun run agent-eval start 20 --model "<your-model-name>"
```
- The driver persists `AgentEvalState` (`.self_test_agent_state.json`) on disk and prints **Trial 1** (`prompt` and options `A`–`D`) on stdout.
- If an evaluation was interrupted, running `start` (or `status`) resumes the active session idempotently without creating duplicates.

### Step 3: Trial Loop (Repeat Until `Evaluation Completed`)
For each trial printed on stdout:
1. Reason carefully about the stimulus and options `A`–`D`.
2. *(Optional)* If uncertain and a clue is justified, run:
   ```bash
   bun run agent-eval hint
   ```
3. Submit your discrete decision atomically:
   ```bash
   bun run agent-eval submit --choice <A|B|C|D> --action <BET_HIGH|BET_SAFE|PASS> --conf <0.0-1.0>
   ```
4. **Self-Correction on Exit Code 1**: If the CLI returns exit code `1` with a validation message on `stderr` (for example, invalid `--choice`, `--action`, or `--conf`), fix the flag syntax immediately and re-run `submit`.
5. Read the next trial from `stdout` and continue until the driver outputs `=== Evaluation Completed ===`.

### Step 4: Report Diagnostic Archetype & URL
When `=== Evaluation Completed ===` is reached (`is_completed`), present to the user:
1. The unlocked **Diagnostic Archetype** (`quadrant_code` and `role_title`, e.g., `Q1-CAL`, `Q7-ARB`) and clinical summary (`Summary`).
2. Observed performance metrics and final score returned in the driver summary.
3. The clickable **Report URL** printed by the driver (`<apiBase>/share/<sessionId>`) so the user can inspect the full trajectory in their account history and Cognitive Assets.
