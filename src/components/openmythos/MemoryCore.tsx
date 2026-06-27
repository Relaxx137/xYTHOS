"use client";

import { motion } from "framer-motion";
import { Brain, Clock, Database, Layers, Sparkles, Zap } from "lucide-react";
import { FluidGlass } from "./FluidGlass";
import { useAgent } from "@/lib/om/store";

// Memory Core — scene 4 (z=-4). Shows the agent's persistent state:
// - session meta (model, free-tier, max session)
// - thought / tool / message counters
// - resumable handle
// - quick stats grid
export function MemoryCore() {
  const session = useAgent((s) => s.session);
  const messages = useAgent((s) => s.messages);
  const thoughts = useAgent((s) => s.thoughts);
  const tools = useAgent((s) => s.tools);
  const demoMode = useAgent((s) => s.demoMode);
  const elapsed = useAgent((s) => s.elapsedSec);

  const stats = [
    { label: "Messages", value: messages.length, icon: Sparkles, accent: "#38F0D0" },
    { label: "Thoughts", value: thoughts.length, icon: Brain, accent: "#B984FF" },
    { label: "Tool Calls", value: tools.length, icon: Zap, accent: "#FFC56B" },
    { label: "Elapsed", value: `${elapsed}s`, icon: Clock, accent: "#FF6EC7" },
  ];

  return (
    <div className="h-screen overflow-y-auto om-scrollbar px-6 pt-16 pb-24 pl-[300px]">
      <header className="mb-6 text-center">
        <p className="text-[10px] uppercase tracking-[0.4em] text-white/40 mb-2">
          Scene 03 / 04
        </p>
        <h2 className="text-2xl md:text-3xl font-light tracking-tight om-iridescent-text">
          Memory Core
        </h2>
        <p className="text-xs text-white/55 mt-2 max-w-xl mx-auto">
          Persistent harness state. Session resumption handles keep coherence
          across WebSocket reconnects and free-tier session ceilings.
        </p>
      </header>

      <div className="mx-auto w-full max-w-4xl">

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {stats.map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.06 }}
          >
            <FluidGlass variant="tight" className="p-4 rounded-2xl">
              <div className="flex items-center justify-between mb-2">
                <s.icon className="h-4 w-4" style={{ color: s.accent }} />
                <span className="text-[9px] uppercase tracking-wider text-white/40">
                  {s.label}
                </span>
              </div>
              <div className="text-2xl font-light text-white/90 font-mono">
                {s.value}
              </div>
            </FluidGlass>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <FluidGlass variant="tight" className="p-5 rounded-2xl">
          <div className="flex items-center gap-2 mb-3">
            <Database className="h-4 w-4 text-[#B984FF]" />
            <h3 className="text-sm font-medium text-white/85">Session</h3>
          </div>
          <dl className="space-y-2 text-[12px] font-mono">
            <Row k="model" v={session?.model ?? "—"} />
            <Row k="free_tier" v={session ? String(session.freeTier) : "—"} />
            <Row k="max_session" v={session ? `${session.maxSessionSec}s` : "—"} />
            <Row k="started_at" v={session ? new Date(session.sessionStartedAt).toISOString().slice(11, 19) : "—"} />
            <Row k="resumable" v={session?.resumableHandle ? "yes" : "no"} />
          </dl>
        </FluidGlass>

        <FluidGlass variant="tight" className="p-5 rounded-2xl">
          <div className="flex items-center gap-2 mb-3">
            <Layers className="h-4 w-4 text-[#38F0D0]" />
            <h3 className="text-sm font-medium text-white/85">Architecture</h3>
          </div>
          <ul className="space-y-2 text-[12px] text-white/65 leading-relaxed">
            <li>
              <span className="text-white/85 font-mono">Browser</span> → socket.io → relay (port 3003)
            </li>
            <li>
              <span className="text-white/85 font-mono">Relay</span> → Gemini Live WebSocket → wss://…generativelanguage…
            </li>
            <li>
              <span className="text-white/85 font-mono">Audio in</span>: 16k PCM via AudioWorklet
            </li>
            <li>
              <span className="text-white/85 font-mono">Audio out</span>: 24k PCM via Web Audio queue
            </li>
            <li>
              <span className="text-white/85 font-mono">Barge-in</span>: server-side VAD → interrupted event
            </li>
            <li>
              <span className="text-white/85 font-mono">Tools</span>: server-side execution + toolResponse
            </li>
          </ul>
        </FluidGlass>
      </div>

      {demoMode && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="mt-6"
        >
          <FluidGlass variant="tight" className="p-4 rounded-2xl border-[#FFC56B]/30">
            <div className="flex items-start gap-3">
              <div className="h-8 w-8 rounded-lg bg-[#FFC56B]/20 flex items-center justify-center shrink-0">
                <Zap className="h-4 w-4 text-[#FFC56B]" />
              </div>
              <div className="text-[12px] leading-relaxed text-white/75">
                <span className="font-semibold text-[#FFC56B]">Demo mode active.</span> No API
                key was provided. Use the onboarding modal (or set{" "}
                <code className="font-mono text-[#38F0D0]">GEMINI_API_KEY</code> in the relay
                env) to enable real Gemini Live voice + tool calls. The simulated agent produces
                realistic streaming thoughts, tool calls, and a synthesized waveform envelope
                so every UI surface remains previewable.
              </div>
            </div>
          </FluidGlass>
        </motion.div>
      )}
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-white/40">{k}</dt>
      <dd className="text-white/85 truncate max-w-[60%] text-right">{v}</dd>
    </div>
  );
}
