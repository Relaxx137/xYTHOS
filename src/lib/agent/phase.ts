// OpenMythos agent — ported from Python to TypeScript.
// 5-phase state machine: PLAN → EXECUTE → REFLECT → VERIFY → DONE
// Phase detection is heuristic + forward-only (no regressions).

export type Phase = "INIT" | "PLAN" | "EXECUTE" | "VERIFY" | "REFLECT" | "DONE";

export const PHASES = ["PLAN", "EXECUTE", "REFLECT", "VERIFY", "DONE"] as const;

export const PHASE_PROMPTS: Record<Phase, string> = {
  INIT: "PHASE: INIT. Awaiting first user message.",
  PLAN:
    "PHASE: PLAN. State in 2-5 lines what you intend to find, which tool you will use, and what evidence would confirm or refute the hypothesis. Then call the tool.",
  EXECUTE:
    "PHASE: EXECUTE. Call exactly the tools your plan called for. Do not call tools speculatively.",
  REFLECT:
    "PHASE: REFLECT. In 1-3 sentences, answer: did the last tool result confirm, refute, or open a new lead? Cite the specific line of output. If you found a vulnerability, call record_finding now.",
  VERIFY:
    "PHASE: VERIFY. You proposed a patch. Re-read the patched code path, ideally run a PoC against original and patched version via the shell tool, and confirm the flaw is gone without breaking legitimate behavior.",
  DONE:
    "PHASE: DONE. Write the structured findings report (see system prompt for the exact format) and call final_message.",
};

// Canonical forward order — index = priority rank. Backward transitions
// from text cues are silently suppressed to prevent PLAN↔EXECUTE thrash.
const PHASE_ORDER: Phase[] = ["INIT", "PLAN", "EXECUTE", "VERIFY", "REFLECT", "DONE"];

const VERIFY_CUES = [
  "let me verify", "verifying", "to verify", "i'll test",
  "i will test", "i will run", "running the poc", "running a quick test",
  "running the original", "running both",
];
const PLAN_CUES = [
  "hypothesis:", "plan:", "next, i will", "next i will",
  "i'll search", "i will search",
];
const REFLECT_CUES = [
  "this confirms", "this refutes", "this opens", "in summary",
  "reflection:", "reflecting",
];
const DONE_CUES = ["## findings", "## summary", "final report"];

export function detectPhaseFromText(text: string, lastPhase: Phase): Phase {
  if (!text) return lastPhase;
  const lower = text.toLowerCase();

  let candidate: Phase = lastPhase;
  if (VERIFY_CUES.some((p) => lower.includes(p))) candidate = "VERIFY";
  else if (PLAN_CUES.some((p) => lower.includes(p))) candidate = "PLAN";
  else if (REFLECT_CUES.some((p) => lower.includes(p))) candidate = "REFLECT";
  else if (DONE_CUES.some((p) => lower.includes(p))) candidate = "DONE";

  // Enforce forward-only
  const currentRank = PHASE_ORDER.indexOf(lastPhase);
  const candidateRank = PHASE_ORDER.indexOf(candidate);
  if (candidateRank < currentRank) return lastPhase;
  return candidate;
}

// ── Token estimation ─────────────────────────────────────────
// ~4 chars/token — good enough for budgeting decisions.
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.floor(text.length / 4));
}

export function totalTokens(messages: { role: string; content?: unknown }[]): number {
  let total = 0;
  for (const m of messages) {
    const c = m.content;
    if (typeof c === "string") {
      total += estimateTokens(c);
    } else if (Array.isArray(c)) {
      for (const part of c) {
        if (part && typeof part === "object" && "text" in part && typeof (part as { text: unknown }).text === "string") {
          total += estimateTokens((part as { text: string }).text);
        }
      }
    }
  }
  return total;
}
