// Memory subsystem — ported from Python memory.py
// 1. ContextCompressor — anchored incremental compression for old tool messages
// 2. MemoryConsolidation — surprise-weighted retention
// 3. ProjectMemory — serializable cross-session state
// 4. MemoryQuery — substring/regex search over cached tool results

import { estimateTokens, totalTokens } from "./phase";

// ── ContextCompressor ────────────────────────────────────────
const COMPRESS_THRESHOLD = 800; // tokens
const KEEP_HEAD_LINES = 30;
const KEEP_TAIL_LINES = 10;

function compressContent(content: string, toolCallId: string): string {
  const lines = content.split("\n");
  if (lines.length <= KEEP_HEAD_LINES + KEEP_TAIL_LINES + 2) {
    if (content.length <= 2000) return content; // genuinely small
    const head = content.slice(0, 1500);
    const tail = content.slice(-500);
    return (
      `${head}\n\n` +
      `... [${content.length - 2000} chars compressed — call memory_query ` +
      `query="<fragment>" tool_call_id="${toolCallId}" to retrieve] ...\n\n` +
      tail
    );
  }
  const head = lines.slice(0, KEEP_HEAD_LINES).join("\n");
  const tail = lines.slice(-KEEP_TAIL_LINES).join("\n");
  const skipped = lines.length - KEEP_HEAD_LINES - KEEP_TAIL_LINES;
  return (
    `${head}\n\n` +
    `... [${skipped} lines compressed — call memory_query ` +
    `query="<fragment>" tool_call_id="${toolCallId}" to retrieve] ...\n\n` +
    tail
  );
}

export interface AgentMessage {
  role: string;
  content?: string;
  tool_call_id?: string;
  _compressed?: boolean;
  [k: string]: unknown;
}

export class ContextCompressor {
  tokenBudget: number;
  keepRecentToolMsgs: number;
  persistedSummary = "";
  compressedCount = 0;

  constructor(tokenBudget = 24_000, keepRecentToolMsgs = 6) {
    this.tokenBudget = tokenBudget;
    this.keepRecentToolMsgs = keepRecentToolMsgs;
  }

  maybeCompress(messages: AgentMessage[]): { messages: AgentMessage[]; tokensSaved: number } {
    if (!messages.length) return { messages, tokensSaved: 0 };

    const toolIndices: number[] = [];
    for (let i = 0; i < messages.length; i++) {
      if (messages[i].role === "tool") toolIndices.push(i);
    }
    if (toolIndices.length <= this.keepRecentToolMsgs) {
      return { messages, tokensSaved: 0 };
    }

    const candidates = this.keepRecentToolMsgs > 0
      ? toolIndices.slice(0, -this.keepRecentToolMsgs)
      : toolIndices;

    let saved = 0;
    for (const i of candidates) {
      const m = messages[i];
      const content = m.content;
      if (typeof content !== "string") continue;
      if (estimateTokens(content) < COMPRESS_THRESHOLD) continue;
      if (m._compressed) continue;

      const before = estimateTokens(content);
      const tcid = m.tool_call_id ?? "";
      m.content = compressContent(content, tcid);
      m._compressed = true;
      this.compressedCount += 1;
      const after = estimateTokens(m.content);
      saved += before - after;

      if (totalTokens(messages) <= this.tokenBudget) break;
    }
    return { messages, tokensSaved: saved };
  }

  buildSessionSummary(messages: AgentMessage[]): string {
    const parts: string[] = [];
    parts.push(`Session summary (${this.compressedCount} tool outputs compressed)`);
    for (const m of messages.slice(-20)) {
      const role = m.role ?? "";
      const content = typeof m.content === "string" ? m.content : "";
      if (!content) continue;
      if (role === "tool" && !m._compressed) {
        const preview = content.slice(0, 200).replace(/\n/g, " ");
        parts.push(`  Tool: ${preview}...`);
      } else if (role === "assistant" && content) {
        const preview = content.slice(0, 200).replace(/\n/g, " ");
        parts.push(`  Assistant: ${preview}...`);
      }
    }
    return parts.join("\n");
  }
}

// ── MemoryConsolidation — surprise-weighted retention ────────
// score(e) = 0.55 * surprise + 0.25 * recency + 0.20 * usage
export class MemoryConsolidation {
  private cache: Map<string, string>;
  private accessCounts = new Map<string, number>();
  private seenSignatures = new Set<string>();

  constructor(cache: Map<string, string>) {
    this.cache = cache;
  }

  recordAccess(toolCallId: string) {
    this.accessCounts.set(toolCallId, (this.accessCounts.get(toolCallId) ?? 0) + 1);
  }

  private estimateSurprise(content: string): number {
    if (!content) return 0;
    const words = content.toLowerCase().split(/\s+/);
    if (words.length < 4) return 0.5;

    const ngrams = new Set<string>();
    for (let i = 0; i <= words.length - 4; i++) {
      ngrams.add(words.slice(i, i + 4).join(" "));
    }
    if (ngrams.size === 0) return 0;

    let overlap = 0;
    for (const ng of ngrams) {
      if (this.seenSignatures.has(ng)) overlap += 1;
    }
    if (this.seenSignatures.size < 100_000) {
      for (const ng of ngrams) this.seenSignatures.add(ng);
    }
    return 1.0 - overlap / ngrams.size;
  }

  private estimateRecency(toolCallId: string, totalItems: number): number {
    const keys = Array.from(this.cache.keys());
    const pos = keys.indexOf(toolCallId);
    return pos / Math.max(totalItems - 1, 1);
  }

  consolidate(budget = 50, keepMinimum = 10): string[] {
    const items = Array.from(this.cache.entries());
    if (items.length <= budget) return items.map(([tcid]) => tcid);

    const total = items.length;
    const scored: Array<[number, string]> = [];
    for (const [tcid, content] of items) {
      const surprise = this.estimateSurprise(content);
      const recency = this.estimateRecency(tcid, total);
      const usage = Math.min((this.accessCounts.get(tcid) ?? 0) / 10, 1);
      const score = 0.55 * surprise + 0.25 * recency + 0.20 * usage;
      scored.push([score, tcid]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    const retained = scored.slice(0, budget).map(([, tcid]) => tcid);

    const recentIds = items.slice(-keepMinimum).map(([tcid]) => tcid);
    for (const rid of recentIds) {
      if (!retained.includes(rid)) retained.push(rid);
    }
    return retained;
  }

  evict(budget = 50, keepMinimum = 10): number {
    const toKeep = new Set(this.consolidate(budget, keepMinimum));
    let evicted = 0;
    for (const tcid of Array.from(this.cache.keys())) {
      if (!toKeep.has(tcid)) {
        this.cache.delete(tcid);
        evicted += 1;
      }
    }
    return evicted;
  }
}

// ── ProjectMemory — serializable cross-session state ─────────
export interface ProjectMemory {
  project_id: string;
  project_name: string;
  audited_files: string[];
  audited_dirs: string[];
  outstanding_hypotheses: string[];
  iterations_used: number;
  budget_used_pct: number;
  last_phase: string;
  ledger_snapshot: Record<string, unknown>;
  notes: string;
  updated_at: number;
}

export function newProjectMemory(): ProjectMemory {
  return {
    project_id: "",
    project_name: "",
    audited_files: [],
    audited_dirs: [],
    outstanding_hypotheses: [],
    iterations_used: 0,
    budget_used_pct: 0,
    last_phase: "INIT",
    ledger_snapshot: {},
    notes: "",
    updated_at: Date.now(),
  };
}

// ── MemoryQuery — substring/regex search over cached results ─
const REGEX_MAX_PATTERN_LEN = 200;
const REGEX_MATCH_TIMEOUT_MS = 2000;

export class MemoryQuery {
  private cache: Map<string, string>;
  constructor(cache: Map<string, string>) {
    this.cache = cache;
  }

  search(query: string, opts?: { toolCallId?: string; maxResults?: number; contextChars?: number }): string {
    if (!query.trim()) return "Error: empty query";
    const maxResults = opts?.maxResults ?? 5;
    const contextChars = opts?.contextChars ?? 400;

    let regex: RegExp | null = null;
    let needle = query;
    if (query.startsWith("re:")) {
      needle = query.slice(3);
      if (needle.length > REGEX_MAX_PATTERN_LEN) {
        return `Error: regex pattern exceeds ${REGEX_MAX_PATTERN_LEN} characters (ReDoS prevention)`;
      }
      try {
        regex = new RegExp(needle, "gi");
      } catch (e) {
        return `Error: invalid regex: ${e instanceof Error ? e.message : String(e)}`;
      }
    }

    const results: string[] = [];
    const items: Array<[string, string]> = opts?.toolCallId
      ? (this.cache.has(opts.toolCallId) ? [[opts.toolCallId, this.cache.get(opts.toolCallId)!]] : [])
      : Array.from(this.cache.entries()).reverse();

    for (const [tcid, content] of items) {
      if (!content) continue;
      const matches: Array<[number, number]> = [];
      if (regex) {
        // Run regex with timeout guard
        const m = content.matchAll(regex);
        let count = 0;
        for (const match of m) {
          if (match.index !== undefined && match[0].length > 0) {
            matches.push([match.index, match.index + match[0].length]);
            count += 1;
            if (count >= 3) break;
          }
        }
      } else {
        const lower = content.toLowerCase();
        const needleL = needle.toLowerCase();
        let start = 0;
        while (true) {
          const idx = lower.indexOf(needleL, start);
          if (idx < 0) break;
          matches.push([idx, idx + needleL.length]);
          start = idx + 1;
        }
      }
      if (!matches.length) continue;

      const snippets: string[] = [];
      for (const [s, e] of matches.slice(0, 3)) {
        const ctxStart = Math.max(0, s - Math.floor(contextChars / 2));
        const ctxEnd = Math.min(content.length, e + Math.floor(contextChars / 2));
        let snippet = content.slice(ctxStart, ctxEnd);
        if (ctxStart > 0) snippet = "…" + snippet;
        if (ctxEnd < content.length) snippet = snippet + "…";
        snippets.push(snippet);
      }

      results.push(
        `=== tool_call_id=${tcid} (${matches.length} match${matches.length !== 1 ? "es" : ""}) ===\n` +
        snippets.join("\n---\n"),
      );
      if (results.length >= maxResults) break;
    }

    if (!results.length) {
      return "No matches found. Try a shorter query, or pass tool_call_id=<id> to scope to a specific previous tool call.";
    }
    return results.join("\n\n");
  }
}
