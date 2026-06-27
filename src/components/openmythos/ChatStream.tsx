"use client";

import { useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Brain, ChevronRight, Terminal } from "lucide-react";
import { useAgent } from "@/lib/om/store";
import { FluidGlass } from "./FluidGlass";
import { cn } from "@/lib/cn";

// Renders the streaming chat: alternating user/assistant bubbles,
// with reasoning blocks and tool-call cards interleaved chronologically.
// Auto-scrolls to bottom on new content.
export function ChatStream({ className }: { className?: string }) {
  const messages = useAgent((s) => s.messages);
  const thoughts = useAgent((s) => s.thoughts);
  const tools = useAgent((s) => s.tools);
  const phase = useAgent((s) => s.phase);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Build a chronological timeline of {type, ts, id, ref} items
  const timeline = [
    ...messages.map((m) => ({ type: "msg" as const, ts: m.ts, id: m.id, ref: m })),
    ...thoughts.map((t) => ({ type: "thought" as const, ts: t.ts, id: t.id, ref: t })),
    ...tools.map((t) => ({ type: "tool" as const, ts: t.ts, id: t.id, ref: t })),
  ].sort((a, b) => a.ts - b.ts);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [timeline.length]);

  return (
    <FluidGlass
      variant="tight"
      className={cn("flex flex-col p-0 overflow-hidden", className)}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/8">
        <div className="flex items-center gap-2">
          <Terminal className="h-3.5 w-3.5 text-[#38F0D0]" />
          <span className="text-xs font-medium tracking-wider uppercase text-white/70">
            Audit Stream
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-white/45 font-mono">
          <span>{messages.filter(m => m.role === "user").length}u</span>
          <span className="opacity-30">·</span>
          <span>{messages.filter(m => m.role === "assistant").length}a</span>
          <span className="opacity-30">·</span>
          <span>{thoughts.length}t</span>
          <span className="opacity-30">·</span>
          <span>{tools.length}tool</span>
        </div>
      </div>

      {/* Timeline */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto om-scrollbar px-4 py-3 space-y-3 min-h-0"
      >
        {timeline.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center py-10">
            <Terminal className="h-7 w-7 text-white/30 mb-2" />
            <p className="text-sm text-white/45">
              Paste code to audit, or ask a security question.
            </p>
            <p className="text-[11px] text-white/30 mt-1">
              Xythos 5 will PLAN → EXECUTE → REFLECT → VERIFY → DONE.
            </p>
          </div>
        )}

        <AnimatePresence initial={false}>
          {timeline.map((item) => {
            if (item.type === "msg") {
              const m = item.ref;
              const isUser = m.role === "user";
              return (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className={cn("flex", isUser ? "justify-end" : "justify-start")}
                >
                  <div
                    className={cn(
                      "max-w-[85%] px-3.5 py-2.5 rounded-lg text-[13px] leading-relaxed",
                      isUser
                        ? "om-glass-pill text-white/90 rounded-br-sm"
                        : "om-glass-tight text-white/95 rounded-bl-sm",
                    )}
                  >
                    <span className={cn(m.partial && "om-cursor-blink")}>
                      {m.text}
                    </span>
                  </div>
                </motion.div>
              );
            }
            if (item.type === "thought") {
              return <ThoughtBlock key={item.id} thought={item.ref} />;
            }
            return <ToolCallCard key={item.id} event={item.ref} />;
          })}
        </AnimatePresence>

        {/* Live phase indicator */}
        {(phase !== "idle" && phase !== "INIT" && phase !== "DONE") && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex items-center gap-2 pl-1 text-[11px] uppercase tracking-[0.2em] text-white/45 font-mono"
          >
            <span className="flex gap-1">
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  className="h-1 w-1 rounded-full bg-white/55"
                  animate={{ opacity: [0.3, 1, 0.3] }}
                  transition={{ duration: 1, repeat: Infinity, delay: i * 0.18 }}
                />
              ))}
            </span>
            <span>{phase.toLowerCase()}</span>
          </motion.div>
        )}
      </div>
    </FluidGlass>
  );
}

function ThoughtBlock({ thought }: { thought: import("@/lib/om/types").ThoughtStep }) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex justify-start"
    >
      <div className="max-w-[90%] rounded-lg rounded-bl-sm om-glass-tight p-3 border-l-2 border-l-[#B984FF]/60">
        <div className="flex items-center gap-1.5 mb-1 text-[10px] uppercase tracking-[0.2em] text-[#B984FF]/85 font-mono">
          <Brain className="h-3 w-3" />
          <span>thought</span>
          {thought.level && (
            <span className="ml-1 px-1.5 py-0.5 rounded-full bg-[#B984FF]/15 text-[9px]">
              {thought.level}
            </span>
          )}
        </div>
        <p className="text-[12px] leading-relaxed text-white/65 italic om-reasoning">
          <span className={cn(thought.partial && "om-cursor-blink")}>{thought.text}</span>
        </p>
      </div>
    </motion.div>
  );
}

function ToolCallCard({ event }: { event: import("@/lib/om/types").ToolEvent }) {
  const accent =
    event.status === "complete" ? "#38F0D0"
    : event.status === "running" ? "#FFC56B"
    : event.status === "error" ? "#FF6E6E"
    : event.status === "cancelled" ? "#888888"
    : "#FFFFFF";

  // Truncate tool output for display — full content is in the memory cache
  const resultStr = typeof event.result === "string" ? event.result : JSON.stringify(event.result ?? "", null, 2);
  const truncated = resultStr.length > 800 ? resultStr.slice(0, 800) : resultStr;
  const truncatedCount = resultStr.length > 800 ? resultStr.length - 800 : 0;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex justify-start"
    >
      <div className="max-w-[92%] w-full rounded-lg rounded-bl-sm om-glass-tight p-3">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <motion.span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: accent }}
              animate={
                event.status === "running"
                  ? { opacity: [1, 0.3, 1], scale: [1, 1.3, 1] }
                  : { opacity: 1, scale: 1 }
              }
              transition={{ duration: 1, repeat: event.status === "running" ? Infinity : 0 }}
            />
            <span className="font-mono text-[12px] text-white/85">{event.name}</span>
            {event.async && (
              <span className="px-1.5 py-0.5 rounded-full bg-white/8 text-[9px] uppercase tracking-wider text-white/55">
                async
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-white/45 font-mono">
            <span>{event.status}</span>
            {event.latencyMs != null && (
              <span className="text-white/35">{event.latencyMs}ms</span>
            )}
          </div>
        </div>

        {/* Args */}
        {Object.keys(event.args ?? {}).length > 0 && (
          <div className="mb-2">
            <div className="text-[9px] uppercase tracking-[0.2em] text-white/35 mb-1 flex items-center gap-1">
              <ChevronRight className="h-2.5 w-2.5" />
              args
            </div>
            <pre className="om-tool-output">
              {JSON.stringify(event.args, null, 2)}
            </pre>
          </div>
        )}

        {/* Result */}
        {event.result != null && (
          <div>
            <div className="text-[9px] uppercase tracking-[0.2em] text-white/35 mb-1 flex items-center gap-1">
              <ChevronRight className="h-2.5 w-2.5" />
              output
            </div>
            <pre className="om-tool-output">{truncated}</pre>
            {truncatedCount > 0 && (
              <div className="om-tool-output-meta">
                {resultStr.length.toLocaleString()} chars · truncated by {truncatedCount.toLocaleString()} · call memory_query to retrieve full
              </div>
            )}
          </div>
        )}

        {/* Error */}
        {event.error && (
          <div className="text-[11px] text-[#FF6E6E]/90 font-mono mt-1">
            {event.error}
          </div>
        )}
      </div>
    </motion.div>
  );
}
