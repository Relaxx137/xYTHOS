"use client";

import { motion } from "framer-motion";
import { ArrowUp, Mic, Square } from "lucide-react";
import { FluidGlass } from "./FluidGlass";
import { useAgent } from "@/lib/om/store";
import { cn } from "@/lib/cn";

interface Props {
  onPTTDown: () => void;
  onPTTUp: () => void;
  onSubmitText: (t: string) => void;
  text: string;
  setText: (v: string) => void;
  recording: boolean;
}

// L-shaped corner input — hugs the bottom-right corner.
//
//   ┌─────────────────────────┐
//   │  (vertical arm)         │
//   │  mic level + PTT        │
//   │                         │
//   │  ┌──────────────────┐   │
//   │  │ text input       │   │ ← horizontal arm extends left
//   │  └──────────────────┘   │
//   │  ┌──┐ ← corner send     │
//   └──┴──┴───────────────────┘
//
// The L is formed by two glass arms meeting at the corner.
// - Horizontal arm: text input + send button at its right end (the corner)
// - Vertical arm: PTT button + mic level bar + session timer
//
// The "inside" of the L is open space (transparent) — only the arms are glass.
// This gives a distinctive L-bracket silhouette wrapping the corner.

const H_ARM_W = 360; // px — horizontal arm extends left
const H_ARM_H = 52;
const V_ARM_W = 52;
const V_ARM_H = 220; // px — vertical arm extends up

export function LCornerInput({
  onPTTDown,
  onPTTUp,
  onSubmitText,
  text,
  setText,
  recording,
}: Props) {
  const micLevel = useAgent((s) => s.micLevel);
  const speakerLevel = useAgent((s) => s.speakerLevel);
  const elapsed = useAgent((s) => s.elapsedSec);
  const max = useAgent((s) => s.session?.maxSessionSec ?? 900);
  const phase = useAgent((s) => s.phase);

  const pct = Math.min(1, elapsed / max);
  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  const accent =
    recording ? "#FF6E6E"
    : phase === "speaking" ? "#FF6EC7"
    : phase === "thinking" ? "#B984FF"
    : phase === "tool-running" ? "#FFC56B"
    : "#38F0D0";

  return (
    <div className="fixed bottom-0 right-0 z-50 pointer-events-none select-none">
      <div
        className="relative"
        style={{ width: H_ARM_W + V_ARM_W, height: H_ARM_H + V_ARM_H }}
      >
        {/* ── Horizontal arm — text input + send ─────────────── */}
        <motion.div
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="absolute pointer-events-auto"
          style={{
            right: V_ARM_W,
            bottom: 0,
            width: H_ARM_W,
            height: H_ARM_H,
          }}
        >
          <FluidGlass
            variant="default"
            className="h-full w-full rounded-l-2xl rounded-tr-md flex items-center pl-3 pr-2 gap-2"
            glow={text.trim() ? "cyan" : "none"}
          >
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && text.trim()) {
                  onSubmitText(text);
                  setText("");
                }
              }}
              placeholder="Speak or type…"
              className="flex-1 h-full bg-transparent text-sm text-white placeholder:text-white/35 focus:outline-none font-sans"
            />
            {/* Mini speaker level (subtle, in the input area) */}
            <div className="flex items-end gap-[2px] h-4 mr-1">
              {Array.from({ length: 5 }).map((_, i) => {
                const h = 3 + i * 2;
                const on = i < Math.round(speakerLevel * 5);
                return (
                  <motion.span
                    key={i}
                    className="w-[2px] rounded-sm"
                    animate={{
                      backgroundColor: on ? "#FF6EC7" : "rgba(255,255,255,0.10)",
                      height: speakerLevel > 0 ? h : Math.max(2, h * 0.5),
                    }}
                    transition={{ duration: 0.08 }}
                  />
                );
              })}
            </div>
            {/* Inline send button */}
            <button
              type="button"
              onClick={() => {
                if (text.trim()) {
                  onSubmitText(text);
                  setText("");
                }
              }}
              disabled={!text.trim()}
              className={cn(
                "h-8 w-8 rounded-xl flex items-center justify-center transition-all",
                text.trim()
                  ? "bg-gradient-to-br from-[#38F0D0] to-[#B984FF] text-[#05030C]"
                  : "bg-white/5 text-white/30",
              )}
              aria-label="Send"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </FluidGlass>
        </motion.div>

        {/* ── Vertical arm — PTT + levels + timer ────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.4 }}
          className="absolute pointer-events-auto"
          style={{
            right: 0,
            bottom: 0,
            width: V_ARM_W,
            height: V_ARM_H,
          }}
        >
          <FluidGlass
            variant="default"
            className="h-full w-full rounded-t-2xl rounded-bl-md flex flex-col items-center pt-3 pb-3 gap-2 relative overflow-hidden"
            glow={recording ? "pink" : "none"}
          >
            {/* PTT button (at top of vertical arm) */}
            <motion.button
              onPointerDown={onPTTDown}
              onPointerUp={onPTTUp}
              onPointerLeave={onPTTUp}
              whileTap={{ scale: 0.9 }}
              className="relative h-9 w-9 rounded-full flex items-center justify-center transition-colors"
              style={{
                background: recording
                  ? "radial-gradient(circle, rgba(255,110,110,0.35), rgba(255,110,110,0.1))"
                  : "rgba(56,240,208,0.15)",
                border: `1px solid ${accent}55`,
              }}
              aria-label="Push to talk"
            >
              {recording ? (
                <Square className="h-3.5 w-3.5 text-[#FF6E6E] fill-current" />
              ) : (
                <Mic className="h-4 w-4 text-[#38F0D0]" />
              )}
              {recording && (
                <motion.span
                  className="absolute inset-0 rounded-full border-2 border-[#FF6E6E]/60"
                  animate={{ opacity: [0.7, 0, 0.7], scale: [1, 1.3, 1] }}
                  transition={{ duration: 1.4, repeat: Infinity }}
                />
              )}
            </motion.button>

            {/* Vertical mic level bar */}
            <div className="flex flex-col-reverse items-center gap-[2px] h-14 my-1">
              {Array.from({ length: 14 }).map((_, i) => {
                const h = 2 + i * 1;
                const on = i < Math.round(micLevel * 14);
                return (
                  <motion.span
                    key={i}
                    className="w-[3px] rounded-sm"
                    animate={{
                      backgroundColor: on ? accent : "rgba(255,255,255,0.08)",
                      height: micLevel > 0 ? Math.max(2, h) : Math.max(2, h * 0.4),
                    }}
                    transition={{ duration: 0.08 }}
                  />
                );
              })}
            </div>

            {/* Session timer (vertical text) */}
            <div className="flex-1" />
            <div className="flex flex-col items-center gap-1">
              {/* Vertical progress bar */}
              <div className="w-[3px] h-12 rounded-full bg-white/8 overflow-hidden flex flex-col-reverse">
                <motion.div
                  className="w-full rounded-full bg-gradient-to-t from-[#38F0D0] via-[#B984FF] to-[#FF6EC7]"
                  style={{ height: `${pct * 100}%` }}
                />
              </div>
              <span className="font-mono text-[9px] text-white/55 [writing-mode:vertical-rl] rotate-180 tracking-wider">
                {mm}:{ss}
              </span>
            </div>
          </FluidGlass>
        </motion.div>

        {/* ── Corner glow accent ─────────────────────────────── */}
        <div
          className="absolute pointer-events-none"
          style={{
            right: V_ARM_W - 4,
            bottom: H_ARM_H - 4,
            width: 24,
            height: 24,
            borderRadius: "50%",
            background: `radial-gradient(circle, ${accent}40, transparent 70%)`,
            filter: "blur(8px)",
          }}
        />
      </div>
    </div>
  );
}
