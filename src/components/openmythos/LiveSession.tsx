"use client";

import { motion } from "framer-motion";
import { ChatStream } from "./ChatStream";
import { FluidGlass } from "./FluidGlass";
import { useAgent } from "@/lib/om/store";

// Live Session — scene 2 (z=-1). Three-column agentic workspace:
// [thoughts rail | chat stream | tool rail]
export function LiveSession() {
  const thoughts = useAgent((s) => s.thoughts);
  const tools = useAgent((s) => s.tools);
  const phase = useAgent((s) => s.phase);

  return (
    <div className="h-screen px-6 pt-16 pb-24">
      <header className="text-center mb-6">
        <p className="text-[10px] uppercase tracking-[0.4em] text-white/40 mb-2">
          Scene 02 / 04
        </p>
        <h2 className="text-2xl md:text-3xl font-light tracking-tight om-iridescent-text">
          Live Session
        </h2>
      </header>

      <div className="mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-[220px_1fr_240px] gap-3 h-[calc(100vh-180px)]">
        {/* Thoughts rail */}
        <FluidGlass variant="tight" className="rounded-2xl p-0 overflow-hidden flex flex-col min-h-0">
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/8">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#B984FF] om-dot-pulse" />
              <span className="text-xs font-medium tracking-wider uppercase text-white/70">
                Thoughts
              </span>
            </div>
            <span className="text-[10px] text-white/40 font-mono">{thoughts.length}</span>
          </div>
          <div className="flex-1 overflow-y-auto om-scrollbar px-3 py-3 space-y-2 min-h-0">
            {thoughts.length === 0 && (
              <div className="text-[11px] text-white/30 px-2 py-4 text-center">
                Reasoning will appear here as the agent thinks.
              </div>
            )}
            {thoughts.map((t) => (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                className="rounded-xl p-2.5 bg-white/4 border-l-2 border-[#B984FF]/50"
              >
                <p className="text-[11px] leading-relaxed text-white/65 italic">
                  {t.text}
                  {t.partial && <span className="om-typing-caret" />}
                </p>
              </motion.div>
            ))}
          </div>
        </FluidGlass>

        {/* Chat stream */}
        <ChatStream className="min-h-0 h-full" />

        {/* Tool rail */}
        <FluidGlass variant="tight" className="rounded-2xl p-0 overflow-hidden flex flex-col min-h-0">
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/8">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full bg-[#FFC56B] ${phase === "tool-running" ? "om-dot-pulse" : ""}`}
              />
              <span className="text-xs font-medium tracking-wider uppercase text-white/70">
                Tool Calls
              </span>
            </div>
            <span className="text-[10px] text-white/40 font-mono">{tools.length}</span>
          </div>
          <div className="flex-1 overflow-y-auto om-scrollbar px-3 py-3 space-y-2 min-h-0">
            {tools.length === 0 && (
              <div className="text-[11px] text-white/30 px-2 py-4 text-center">
                Tool invocations stream here.
              </div>
            )}
            {tools.map((t) => {
              const accent =
                t.status === "complete" ? "#38F0D0"
                : t.status === "running" ? "#FFC56B"
                : t.status === "error" ? "#FF6E6E"
                : "#FFFFFF";
              return (
                <motion.div
                  key={t.id}
                  layout
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="rounded-xl p-2.5 bg-white/4 border-l-2"
                  style={{ borderColor: `${accent}80` }}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-[11px] text-white/85 truncate">{t.name}</span>
                    <span className="text-[9px] uppercase tracking-wider" style={{ color: accent }}>
                      {t.status}
                    </span>
                  </div>
                  {Object.keys(t.args ?? {}).length > 0 && (
                    <pre className="font-mono text-[10px] text-white/55 whitespace-pre-wrap break-all leading-snug">
                      {JSON.stringify(t.args).slice(0, 120)}
                    </pre>
                  )}
                  {t.latencyMs != null && (
                    <div className="text-[9px] text-white/35 font-mono mt-1">{t.latencyMs}ms</div>
                  )}
                </motion.div>
              );
            })}
          </div>
        </FluidGlass>
      </div>
    </div>
  );
}
