// Xythos 5 — OpenMythos Agent Relay
// ─────────────────────────────────────────────────────────────
// Standalone socket.io service that:
//   1. Holds the user's Gemini API key (sent via set-key, never persisted)
//   2. Runs the OpenMythos 5-phase agent loop (PLAN → EXECUTE → REFLECT → VERIFY → DONE)
//   3. Streams events: phase, text, reasoning, tool_call, tool_output, finding,
//      budget, cost, health — all over socket.io
//   4. Falls back to a realistic simulated agent when no API key is set
//   5. Also supports Gemini Live voice sessions (audio in/out) — optional,
//      can be enabled later. For now, focus is the text+tool audit workflow.
//
// Port: 3003. Browser connects via io("/?XTransformPort=3003") or directly.

import { createServer } from "http";
import { Server } from "socket.io";

const PORT = 3003;
const MAX_SESSION_SEC = 15 * 60;

const httpServer = createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ service: "xythos5-relay", ok: true }));
});

const io = new Server(httpServer, {
  cors: {
    origin: true,
    methods: ["GET", "POST"],
    credentials: true,
  },
  maxHttpBufferSize: 1e6,
  allowEIO3: true,
});

// ── Dynamic import of the agent (TS module) ──────────────────
// We import from the project's src/lib/agent via tsx-style resolution.
// Bun supports running .ts directly, so we can import the source.
import { OpenMythosAgent, type AgentEvent } from "../../src/lib/agent/agent";
import type { AgentMessage } from "../../src/lib/agent/memory";

io.on("connection", (socket) => {
  let agent: OpenMythosAgent | null = null;
  let messages: AgentMessage[] = [];
  let workspace = new Map<string, string>();
  let mode: "real" | "demo" | "none" = "none";
  let started = false;

  console.log("[relay] client connected", socket.id);

  socket.on("relay", async (msg) => {
    try {
      // ── set-key ──────────────────────────────────────────
      if (msg.t === "set-key") {
        const key = msg.apiKey?.trim();
        if (!key) {
          socket.emit("relay", { t: "key-set", valid: false, error: "empty key" });
          return;
        }
        try {
          agent = new OpenMythosAgent({ apiKey: key });
          socket.emit("relay", {
            t: "key-set",
            valid: true,
            model: agent.model,
          });
          console.log("[relay] client set API key", socket.id);
        } catch (e) {
          socket.emit("relay", {
            t: "key-set",
            valid: false,
            error: String(e),
          });
        }
        return;
      }

      // ── health-check ─────────────────────────────────────
      if (msg.t === "health-check") {
        if (!agent) {
          socket.emit("relay", {
            t: "health",
            ok: false,
            provider: "none",
            model: "none",
            latencyMs: 0,
            detail: "No API key set",
          });
          return;
        }
        const r = await agent.healthCheck();
        socket.emit("relay", {
          t: "health",
          ok: r.ok,
          provider: r.provider,
          model: r.model,
          latencyMs: r.latencyMs,
          detail: r.detail,
        });
        return;
      }

      // ── start ────────────────────────────────────────────
      if (msg.t === "start") {
        if (started) return;
        started = true;
        if (agent) {
          mode = "real";
          socket.emit("relay", {
            t: "ready",
            session: {
              model: agent.model,
              provider: agent.provider,
              freeTier: true,
              maxSessionSec: MAX_SESSION_SEC,
              sessionStartedAt: Date.now(),
              maxIterations: agent.maxIterations,
              tokenBudget: agent.tokenBudget,
            },
          });
        } else {
          mode = "demo";
          socket.emit("relay", {
            t: "demo-mode",
            reason: "No API key set — running simulated agent",
          });
          socket.emit("relay", {
            t: "ready",
            session: {
              model: "gemini-2.5-flash (simulated)",
              provider: "demo",
              freeTier: true,
              maxSessionSec: MAX_SESSION_SEC,
              sessionStartedAt: Date.now(),
              maxIterations: 30,
              tokenBudget: 24_000,
            },
          });
        }
        return;
      }

      // ── text (run the agent loop) ────────────────────────
      if (msg.t === "text") {
        if (msg.workspace) {
          for (const [k, v] of Object.entries(msg.workspace)) workspace.set(k, v);
        }
        messages.push({ role: "user", content: msg.text });

        if (mode === "demo") {
          await runDemoTurn(socket, msg.text);
          return;
        }
        if (!agent) return;

        // Stream events from the agent
        try {
          for await (const ev of agent.stream(messages, workspace)) {
            relayAgentEvent(socket, ev);
            if (ev.type === "done" || ev.type === "error") break;
          }
          socket.emit("relay", { t: "turn-complete" });
        } catch (e) {
          socket.emit("relay", {
            t: "error",
            message: `Agent error: ${e instanceof Error ? e.message : String(e)}`,
            recoverable: true,
          });
        }
        return;
      }

      // ── stop / interrupt ─────────────────────────────────
      if (msg.t === "stop") {
        messages = [];
        workspace = new Map();
        started = false;
        mode = "none";
        return;
      }
      if (msg.t === "interrupt") {
        socket.emit("relay", { t: "interrupted" });
        return;
      }
    } catch (err) {
      socket.emit("relay", {
        t: "error",
        message: String(err),
        recoverable: true,
      });
    }
  });

  socket.on("disconnect", () => {
    console.log("[relay] client disconnected", socket.id);
    messages = [];
    workspace = new Map();
  });
});

// ── Relay agent events → client ──────────────────────────────
function relayAgentEvent(socket: import("socket.io").Socket, ev: AgentEvent) {
  switch (ev.type) {
    case "text":
      socket.emit("relay", { t: "text", content: String(ev.content ?? ""), partial: true });
      break;
    case "reasoning":
      socket.emit("relay", { t: "reasoning", content: String(ev.content ?? "") });
      break;
    case "phase":
      socket.emit("relay", {
        t: "phase",
        phase: ev.phase as never,
        iteration: Number(ev.iteration ?? 0),
        budgetUsedPct: Number(ev.budget_used_pct ?? 0),
      });
      break;
    case "budget":
      socket.emit("relay", {
        t: "budget",
        level: (ev.level ?? "info") as never,
        message: String(ev.content ?? ""),
        iteration: 0, maxIterations: 150, budgetUsedPct: 0,
      });
      break;
    case "cost":
      socket.emit("relay", {
        t: "cost",
        info: {
          inTokens: (ev.totals as { in: number }).in ?? 0,
          outTokens: (ev.totals as { out: number }).out ?? 0,
          costUsd: Number(ev.cost_usd ?? 0),
          provider: String(ev.provider ?? ""),
          model: String(ev.model ?? ""),
        },
      });
      break;
    case "tool_call": {
      const id = `tev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      socket.emit("relay", {
        t: "tool",
        event: {
          id, callId: id, name: String(ev.name ?? ""),
          args: safeParseArgs(String(ev.arguments ?? "{}")),
          ts: Date.now(), status: "running",
        },
      });
      break;
    }
    case "tool_output": {
      const id = `tev_${Date.now()}_done`;
      socket.emit("relay", {
        t: "tool",
        event: {
          id, callId: id, name: String(ev.name ?? ""),
          args: safeParseArgs(String(ev.arguments ?? "{}")),
          ts: Date.now(), status: "complete",
          result: String(ev.content ?? ""),
        },
      });
      break;
    }
    case "finding":
      socket.emit("relay", { t: "finding", finding: ev.finding as never });
      break;
    case "done":
      socket.emit("relay", { t: "transcript", dir: "out", text: String(ev.content ?? ""), partial: false });
      break;
    case "error":
      socket.emit("relay", { t: "error", message: String(ev.content ?? ""), recoverable: true });
      break;
  }
}

function safeParseArgs(s: string): Record<string, unknown> {
  try { return JSON.parse(s); } catch { return { raw: s }; }
}

// ── Demo mode — fully simulated 5-phase agent ────────────────
async function runDemoTurn(socket: import("socket.io").Socket, userText: string) {
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  // 1) Phase: PLAN
  socket.emit("relay", { t: "phase", phase: "PLAN", iteration: 1, budgetUsedPct: 5 });
  await sleep(200);
  const planText = `Hypothesis: scan "${userText.slice(0, 50)}" for common vulnerability classes — SQL injection (CWE-89), XSS (CWE-79), path traversal (CWE-22). I'll call record_finding if any are confirmed.`;
  for (let i = 0; i < planText.length; i += 4) {
    socket.emit("relay", { t: "text", content: planText.slice(0, i + 4), partial: true });
    await sleep(15);
  }
  socket.emit("relay", { t: "text", content: planText, partial: false });
  await sleep(300);

  // 2) Phase: EXECUTE — tool call
  socket.emit("relay", { t: "phase", phase: "EXECUTE", iteration: 2, budgetUsedPct: 12 });
  const tcId = `tev_${Date.now()}_mem`;
  socket.emit("relay", {
    t: "tool",
    event: {
      id: tcId, callId: tcId, name: "memory_query",
      args: { query: "vulnerability" },
      ts: Date.now(), status: "running",
    },
  });
  await sleep(400);
  socket.emit("relay", {
    t: "tool",
    event: {
      id: tcId, callId: tcId, name: "memory_query",
      args: { query: "vulnerability" },
      ts: Date.now(), status: "complete",
      latencyMs: 400,
      result: "No matches found. Workspace is empty — paste code to audit.",
    },
  });
  await sleep(300);

  // 3) Phase: REFLECT
  socket.emit("relay", { t: "phase", phase: "REFLECT", iteration: 3, budgetUsedPct: 18 });
  const reflectText = `This refutes my hypothesis — the workspace has no prior tool outputs. To proceed, I need the user to paste the code they want audited. Until then, I can describe common audit patterns.`;
  for (let i = 0; i < reflectText.length; i += 4) {
    socket.emit("relay", { t: "text", content: reflectText.slice(0, i + 4), partial: true });
    await sleep(15);
  }
  socket.emit("relay", { t: "text", content: reflectText, partial: false });
  await sleep(400);

  // 4) Cost event
  socket.emit("relay", {
    t: "cost",
    info: {
      inTokens: 850, outTokens: 320, costUsd: 0.0023,
      provider: "demo", model: "simulated",
    },
  });

  // 5) Phase: DONE
  socket.emit("relay", { t: "phase", phase: "DONE", iteration: 4, budgetUsedPct: 25 });
  const finalText = "Paste your code into the workspace and I'll audit it for SQL injection, XSS, path traversal, and other CWE classes. Speak naturally — I'll narrate my plan, call tools, reflect on results, and verify patches.";
  socket.emit("relay", { t: "transcript", dir: "out", text: finalText, partial: false });
  socket.emit("relay", { t: "turn-complete" });
}

httpServer.listen(PORT, () => {
  console.log(`[xythos5-relay] listening on :${PORT}`);
  console.log(`[xythos5-relay] Waiting for client set-key (or demo mode on skip)`);
});
