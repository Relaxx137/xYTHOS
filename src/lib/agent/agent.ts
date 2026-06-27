// OpenMythos agent — TypeScript port of the loop engine.
//
// 5-phase state machine: PLAN → EXECUTE → REFLECT → VERIFY → DONE
// Emits streaming events over a callback. Uses Gemini Live API
// (for voice) but also runs the OpenAI-style text/tool-call loop
// for the cybersecurity audit workflow.
//
// Events emitted (mirrors the Python contract):
//   { type: "phase",     phase, iteration, budget_used_pct }
//   { type: "text",      content }                  // partial text
//   { type: "reasoning", content }                  // model thinking
//   { type: "tool_call", name, arguments }
//   { type: "tool_output", name, arguments, content, partial }
//   { type: "finding",   finding }                  // new/updated finding
//   { type: "budget",    level: "info"|"warn"|"critical", content }
//   { type: "cost",      totals, cost_usd, provider, model }
//   { type: "done",      content }
//   { type: "error",     content }

import { GoogleGenAI, Type, type Schema } from "@google/genai";
import {
  PHASE_PROMPTS,
  detectPhaseFromText,
  type Phase,
  estimateTokens,
} from "./phase";
import { FindingsLedger, type Finding } from "./findings";
import {
  ContextCompressor,
  MemoryConsolidation,
  MemoryQuery,
  newProjectMemory,
  type AgentMessage,
  type ProjectMemory,
} from "./memory";
import { SYSTEM_PROMPT, tuneSystemPrompt } from "./prompts";
import { TokenTracker } from "./tokens";

export interface AgentEvent {
  type: string;
  [k: string]: unknown;
}

export interface AgentConfig {
  apiKey: string;
  model?: string;
  maxIterations?: number;
  tokenBudget?: number;
  thinkingTokenBudget?: number;
  provider?: string;
}

// Tool registry — mirrors the Python Tool class.
interface ToolHandler {
  (args: Record<string, unknown>, ctx: ToolContext): Promise<string> | string;
}
interface ToolDef {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  handler: ToolHandler;
}

export interface ToolContext {
  ledger: FindingsLedger;
  toolResultsCache: Map<string, string>;
  memory: ProjectMemory;
  emit: (event: AgentEvent) => void;
}

const DEFAULT_MODEL = "gemini-2.5-flash";

export class OpenMythosAgent {
  ai: GoogleGenAI;
  model: string;
  maxIterations: number;
  tokenBudget: number;
  thinkingTokenBudget: number;
  provider: string;
  systemPrompt: string;

  ledger = new FindingsLedger();
  compressor: ContextCompressor;
  consolidation: MemoryConsolidation;
  memory: ProjectMemory = newProjectMemory();
  tokens = new TokenTracker();
  toolResultsCache = new Map<string, string>();

  private tools = new Map<string, ToolDef>();
  private finalToolName: string | null = null;

  constructor(config: AgentConfig) {
    this.ai = new GoogleGenAI({ apiKey: config.apiKey });
    this.model = config.model ?? DEFAULT_MODEL;
    this.maxIterations = config.maxIterations ?? 150;
    this.tokenBudget = config.tokenBudget ?? 24_000;
    this.thinkingTokenBudget = config.thinkingTokenBudget ?? 2000;
    this.provider = config.provider ?? "gemini";
    this.compressor = new ContextCompressor(this.tokenBudget);
    this.consolidation = new MemoryConsolidation(this.toolResultsCache);
    this.systemPrompt = tuneSystemPrompt(SYSTEM_PROMPT, this.provider);

    // Register built-in tools
    this.registerTool({
      name: "record_finding",
      description:
        "Record a confirmed vulnerability or hardening suggestion in the findings ledger. " +
        "Call this whenever you confirm a flaw — the host dedupes by signature.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: "Short title for the finding" },
          cwe: { type: Type.STRING, description: "CWE class, e.g. CWE-89" },
          severity: { type: Type.STRING, description: "Critical | High | Medium | Low | Info" },
          cvss_vector: { type: Type.STRING, description: "CVSS 3.1 vector or 'n/a'" },
          location: { type: Type.STRING, description: "file:line — symbol" },
          mechanism: { type: Type.STRING, description: "How the bug is reachable and exploitable" },
          poc: { type: Type.STRING, description: "Minimal proof-of-concept snippet" },
          impact: { type: Type.STRING, description: "What an adversary gains" },
          patch: { type: Type.STRING, description: "Unified diff or before/after snippet" },
          verification: { type: Type.STRING, description: "What you ran and observed" },
          finding_type: { type: Type.STRING, description: "'vuln' or 'info'" },
        },
        required: ["title", "cwe", "severity", "location", "mechanism"],
      },
      handler: (args, ctx) => {
        const f = ctx.ledger.record({
          title: String(args.title ?? ""),
          cwe: String(args.cwe ?? ""),
          severity: (args.severity as Finding["severity"]) ?? "Info",
          cvss_vector: String(args.cvss_vector ?? ""),
          location: String(args.location ?? ""),
          mechanism: String(args.mechanism ?? ""),
          poc: String(args.poc ?? ""),
          impact: String(args.impact ?? ""),
          patch: String(args.patch ?? ""),
          verification: String(args.verification ?? ""),
          finding_type: (args.finding_type as "vuln" | "info") ?? "vuln",
        });
        ctx.emit({ type: "finding", finding: f });
        return `Recorded finding ${f.id}: ${f.title} [${f.severity}] — ${f.cwe} @ ${f.location}`;
      },
    });

    this.registerTool({
      name: "list_findings",
      description: "List all findings currently in the ledger.",
      parameters: { type: Type.OBJECT, properties: {} },
      handler: (_args, ctx) => {
        const all = ctx.ledger.all();
        if (!all.length) return "No findings recorded yet.";
        return all
          .map((f) => `${f.id} [${f.severity}] ${f.cwe} @ ${f.location} — ${f.title}`)
          .join("\n");
      },
    });

    this.registerTool({
      name: "memory_query",
      description:
        "Search cached tool outputs by substring or regex (prefix 're:'). " +
        "Use this when a previous tool result seems missing — it was likely compressed.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING, description: "Substring or 're:<regex>'" },
          tool_call_id: { type: Type.STRING, description: "Optional: scope to one previous tool call" },
        },
        required: ["query"],
      },
      handler: (args, ctx) => {
        const mq = new MemoryQuery(ctx.toolResultsCache);
        return mq.search(String(args.query ?? ""), {
          toolCallId: args.tool_call_id ? String(args.tool_call_id) : undefined,
        });
      },
    });

    this.registerTool({
      name: "read_file",
      description: "Read a file's contents from the audit workspace.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          path: { type: Type.STRING, description: "File path (relative to workspace root)" },
        },
        required: ["path"],
      },
      handler: (args, ctx) => {
        const path = String(args.path ?? "");
        if (!path) return "Error: path required";
        // In this harness, the agent operates on text the user pasted.
        // We keep a workspace map at the relay level; if no such file,
        // return an honest error.
        const ws = (ctx as ToolContext & { workspace?: Map<string, string> }).workspace;
        if (ws && ws.has(path)) {
          ctx.memory.audited_files.push(path);
          return ws.get(path)!;
        }
        return `Error: file '${path}' not found in workspace. Ask the user to paste the code.`;
      },
    });

    this.registerTool({
      name: "fetch_webpage",
      description: "Fetch a URL and return its text content (useful for CVE references).",
      parameters: {
        type: Type.OBJECT,
        properties: { url: { type: Type.STRING, description: "URL to fetch" } },
        required: ["url"],
      },
      handler: async (args) => {
        const url = String(args.url ?? "");
        if (!url) return "Error: url required";
        try {
          const r = await fetch(url, { signal: AbortSignal.timeout(10_000) });
          if (!r.ok) return `Error: HTTP ${r.status}`;
          const text = await r.text();
          // Strip HTML tags crudely
          const stripped = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
          return stripped.slice(0, 10_000);
        } catch (e) {
          return `Error: ${e instanceof Error ? e.message : String(e)}`;
        }
      },
    });

    this.registerTool({
      name: "shell",
      description:
        "Run a shell command in the audit workspace. Use for PoCs, dependency scans, grep, etc.",
      parameters: {
        type: Type.OBJECT,
        properties: { command: { type: Type.STRING, description: "Shell command to run" } },
        required: ["command"],
      },
      handler: async (args) => {
        const cmd = String(args.command ?? "");
        if (!cmd) return "Error: command required";
        try {
          const { exec } = await import("child_process");
          return await new Promise<string>((resolve) => {
            exec(cmd, { timeout: 15_000, cwd: "/tmp" }, (err, stdout, stderr) => {
              const out = (stdout ?? "").toString().slice(0, 10_000);
              const errStr = (stderr ?? "").toString().slice(0, 2000);
              if (err) resolve(`Error: ${err.message}\n${errStr}\n${out}`);
              else resolve(`${out}\n${errStr ? "--- stderr ---\n" + errStr : ""}`.trim());
            });
          });
        } catch (e) {
          return `Error: ${e instanceof Error ? e.message : String(e)}`;
        }
      },
    });

    this.registerTool({
      name: "final_message",
      description:
        "End the audit turn. Call this only when findings report is written and patches verified.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING, description: "Brief summary of findings for voice playback" },
        },
        required: ["summary"],
      },
      handler: (args) => {
        return String(args.summary ?? "Audit complete.");
      },
    });

    this.finalToolName = "final_message";
  }

  registerTool(tool: ToolDef) {
    this.tools.set(tool.name, tool);
  }

  // ── Tool specs for Gemini ──────────────────────────────────
  private geminiToolSpecs() {
    return [
      {
        functionDeclarations: Array.from(this.tools.values()).map((t) => ({
          name: t.name,
          description: t.description,
          parameters: t.parameters as Schema,
        })),
      },
    ];
  }

  // ── Main loop — streams events ─────────────────────────────
  async *stream(
    messages: AgentMessage[],
    workspace?: Map<string, string>,
  ): AsyncGenerator<AgentEvent> {
    let iteration = 0;
    let phase: Phase = "PLAN";
    let warned75 = false;
    let warned90 = false;

    // Inject system prompt if not present
    if (this.systemPrompt && (!messages.length || messages[0].role !== "system")) {
      messages.unshift({ role: "system", content: this.systemPrompt });
    }

    while (true) {
      iteration += 1;
      this.memory.iterations_used = iteration;
      const budgetPct = (iteration / this.maxIterations) * 100;
      this.memory.budget_used_pct = Math.round(budgetPct * 10) / 10;
      this.memory.last_phase = phase;
      this.memory.updated_at = Date.now();

      if (iteration > this.maxIterations) {
        yield {
          type: "error",
          content: `Agent did not call final_message after ${this.maxIterations} iterations. Ledger has ${this.ledger.all().length} finding(s).`,
        };
        return;
      }

      // Budget warnings
      if (budgetPct >= 75 && !warned75) {
        warned75 = true;
        yield {
          type: "budget",
          level: "warn",
          content: `75% of iteration budget consumed (${iteration}/${this.maxIterations}). Start wrapping up — verify patches and write the findings report.`,
        };
      }
      if (budgetPct >= 90 && !warned90) {
        warned90 = true;
        yield {
          type: "budget",
          level: "critical",
          content: `90% of iteration budget consumed (${iteration}/${this.maxIterations}). Call final_message with what you have. Do not start new investigations.`,
        };
      }

      // Emit phase event at top of each iteration
      yield { type: "phase", phase, iteration, budget_used_pct: this.memory.budget_used_pct };

      // Inject phase cue as a system note (re-use last system slot if it's ours)
      const phaseCue: AgentMessage = { role: "system", content: PHASE_PROMPTS[phase] };
      const last = messages[messages.length - 1];
      if (last && last.role === "system" && typeof last.content === "string" && last.content.startsWith("PHASE:")) {
        messages[messages.length - 1] = phaseCue;
      } else {
        messages.push(phaseCue);
      }

      // Compress old tool outputs if over budget
      const prevCount = this.compressor.compressedCount;
      this.compressor.maybeCompress(messages);
      if (this.compressor.compressedCount > prevCount) {
        const summary = this.compressor.buildSessionSummary(messages);
        if (summary) this.compressor.persistedSummary = summary;
      }

      // Periodic memory consolidation
      if (iteration % 20 === 0 && this.toolResultsCache.size > 50) {
        this.consolidation.evict(50, 10);
      }

      // Build Gemini contents from messages (skip system role — Gemini uses systemInstruction)
      const contents = messages
        .filter((m) => m.role !== "system")
        .map((m) => {
          const role = m.role === "assistant" ? "model" : m.role === "tool" ? "function" : "user";
          // For tool messages, Gemini expects functionResponse parts
          if (m.role === "tool" && m.tool_call_id) {
            return {
              role: "function",
              parts: [{ functionResponse: { name: m.tool_call_id, response: { result: m.content ?? "" } } }],
            } as const;
          }
          return { role, parts: [{ text: String(m.content ?? "") }] } as const;
        });

      // Make the API call
      let collectedContent = "";
      let collectedReasoning = "";
      const collectedToolCalls: Array<{ id: string; name: string; args: string }> = [];
      let usageThisIter = false;

      try {
        const responseStream = await this.ai.models.generateContentStream({
          model: this.model,
          contents,
          config: {
            systemInstruction: this.systemPrompt,
            temperature: 0.7,
            tools: this.geminiToolSpecs(),
            thinkingConfig: { thinkingBudget: this.thinkingTokenBudget },
          },
        });

        for await (const chunk of responseStream) {
          const text = chunk.text ?? "";
          if (text) {
            collectedContent += text;
            yield { type: "text", content: text };
          }
          // Reasoning / thinking — Gemini exposes via .parts[].thought
          const parts = chunk.candidates?.[0]?.content?.parts ?? [];
          for (const p of parts) {
            if (p.thought && typeof p.text === "string" && p.text) {
              collectedReasoning += p.text;
              yield { type: "reasoning", content: p.text };
            }
          }
          // Tool calls
          for (const part of parts) {
            if (part.functionCall) {
              const fc = part.functionCall;
              const id = `${fc.name}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
              collectedToolCalls.push({
                id,
                name: fc.name,
                args: JSON.stringify(fc.args ?? {}),
              });
            }
          }
          // Usage
          const usage = chunk.usageMetadata;
          if (usage) {
            const inT = usage.promptTokenCount ?? 0;
            const outT = usage.candidatesTokenCount ?? 0;
            if (inT || outT) {
              this.tokens.addUsage(this.provider, this.model, { inputTokens: inT, outputTokens: outT });
              usageThisIter = true;
            }
          }
        }
      } catch (err) {
        yield { type: "error", content: `Provider error: ${err instanceof Error ? err.message : String(err)}` };
        return;
      }

      // Estimate tokens if provider didn't return usage
      if (!usageThisIter) {
        const estIn = this.tokens.estimateInputTokens(messages);
        const estOut = Math.max(1, Math.floor(collectedContent.length / 4));
        this.tokens.addUsage(this.provider, this.model, { inputTokens: estIn, outputTokens: estOut });
      }

      // Emit cost event
      const totals = this.tokens.totalTokens();
      yield {
        type: "cost",
        totals,
        cost_usd: this.tokens.totalCostUsd(),
        provider: this.provider,
        model: this.model,
      };

      // Drop the phase cue
      const lastMsg = messages[messages.length - 1];
      if (lastMsg && lastMsg.role === "system" && typeof lastMsg.content === "string" && lastMsg.content.startsWith("PHASE:")) {
        messages.pop();
      }

      // Phase detection from text
      const newPhase = detectPhaseFromText(collectedContent, phase);
      if (newPhase !== phase) {
        phase = newPhase;
        yield { type: "phase", phase, iteration, budget_used_pct: this.memory.budget_used_pct };
      }

      // Handle tool calls
      if (collectedToolCalls.length) {
        // Append assistant message with tool calls
        messages.push({
          role: "assistant",
          content: collectedContent || undefined,
        });

        // Check for final_message
        const finalCall = collectedToolCalls.find((tc) => tc.name === this.finalToolName);
        if (finalCall) {
          let finalSummary = "";
          try {
            const a = JSON.parse(finalCall.args);
            finalSummary = String(a.summary ?? "");
          } catch {}
          this.memory.ledger_snapshot = this.ledger.summary();
          yield { type: "done", content: finalSummary || collectedContent };
          return;
        }

        // Execute remaining tools
        const ctx: ToolContext & { workspace?: Map<string, string> } = {
          ledger: this.ledger,
          toolResultsCache: this.toolResultsCache,
          memory: this.memory,
          emit: (e) => { /* events emitted via yields below */ },
          workspace,
        };

        for (const tc of collectedToolCalls) {
          yield { type: "tool_call", name: tc.name, arguments: tc.args };
          const tool = this.tools.get(tc.name);
          let result: string;
          if (!tool) {
            result = `Error: Tool '${tc.name}' not found`;
          } else {
            let parsedArgs: Record<string, unknown> = {};
            try { parsedArgs = JSON.parse(tc.args); } catch {}
            try {
              const r = await tool.handler(parsedArgs, ctx);
              result = typeof r === "string" ? r : String(r);
            } catch (e) {
              result = `Error executing ${tc.name}: ${e instanceof Error ? e.message : String(e)}`;
            }
          }
          this.toolResultsCache.set(tc.id, result);
          yield { type: "tool_output", name: tc.name, arguments: tc.args, content: result, partial: false };

          // Track audited files
          if (tc.name === "read_file" && !result.startsWith("Error")) {
            try {
              const a = JSON.parse(tc.args);
              if (a.path && !this.memory.audited_files.includes(String(a.path))) {
                this.memory.audited_files.push(String(a.path));
              }
            } catch {}
          }

          // Append tool result to messages for next iteration
          messages.push({ role: "tool", tool_call_id: tc.name, content: result });
        }

        // After tool execution, advance phase
        if (phase === "PLAN") phase = "EXECUTE";
        else if (phase === "EXECUTE") phase = "REFLECT";
        else if (phase === "VERIFY") phase = "REFLECT";

        // Continue the loop for the next model turn
        continue;
      }

      // No tool calls — if model emitted text but no final_message, advance
      if (phase === "REFLECT") phase = "PLAN";

      // If we got here with no content and no tool calls, we're done
      if (!collectedContent && !collectedToolCalls.length) {
        yield { type: "done", content: "" };
        return;
      }

      // If the model emitted text without a tool call, and we're in PLAN/REFLECT,
      // the model may be narrating. Continue the loop for another iteration.
      // But prevent infinite loops: if 3 iterations pass with text-only, end.
      if (iteration >= 3 && !collectedToolCalls.length) {
        yield { type: "done", content: collectedContent };
        return;
      }
    }
  }

  // ── Health check ───────────────────────────────────────────
  async healthCheck(timeoutMs = 10_000): Promise<{ ok: boolean; provider: string; model: string; latencyMs: number; detail?: string }> {
    const start = Date.now();
    try {
      const r = await Promise.race([
        this.ai.models.generateContent({
          model: this.model,
          contents: "Reply with the single word OK.",
        }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), timeoutMs)),
      ]);
      const text = r.text ?? "";
      return {
        ok: true,
        provider: this.provider,
        model: this.model,
        latencyMs: Date.now() - start,
        detail: text.slice(0, 50),
      };
    } catch (e) {
      return {
        ok: false,
        provider: this.provider,
        model: this.model,
        latencyMs: Date.now() - start,
        detail: e instanceof Error ? e.message : String(e),
      };
    }
  }
}
