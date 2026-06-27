"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useAgent } from "@/lib/om/store";
import { XythosLogo } from "./XythosLogo";

// Landing overlay — shown when no messages yet and phase is idle.
// Matches OpenMythos landing page: centered logo + ambient prompt.
export function LandingOverlay() {
  const messages = useAgent((s) => s.messages);
  const phase = useAgent((s) => s.phase);

  // Show only when there are no messages and agent is idle
  const visible = messages.length === 0 && (phase === "idle" || phase === "INIT");

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.4 } }}
          className="absolute inset-0 z-20 pointer-events-none flex flex-col items-center justify-center"
        >
          {/* Centered logo */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            className="mb-8"
          >
            <XythosLogo height={56} className="om-logo-pixel" />
          </motion.div>

          {/* Subtitle */}
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.7, delay: 0.2 }}
            className="text-[11px] uppercase tracking-[0.4em] text-white/35 mb-12 text-center"
          >
            Defensive Cybersecurity Agent
          </motion.p>

          {/* Braille spinner */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.6, 0.4, 0.6] }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
            className="text-2xl text-[#38F0D0] font-mono"
            style={{ lineHeight: 1 }}
          >
            <BrailleSpinner />
          </motion.div>

          {/* Bottom prompt */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.7, delay: 0.6 }}
            className="absolute bottom-32 left-1/2 -translate-x-1/2 text-center"
          >
            <p className="text-[11px] uppercase tracking-[0.3em] text-white/35">
              Paste code · ask a question · speak
            </p>
            <motion.p
              animate={{ opacity: [0.35, 0.7, 0.35] }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
              className="text-[10px] text-white/25 mt-1 font-mono"
            >
              5-phase: PLAN → EXECUTE → REFLECT → VERIFY → DONE
            </motion.p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// Animated braille spinner — cycles through ⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏
function BrailleSpinner() {
  const frames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
  return (
    <motion.span
      animate={{ opacity: [1, 0.6, 1] }}
      transition={{ duration: 1.2, repeat: Infinity, steps: 10 }}
      className="inline-block"
    >
      <BrailleFrame frames={frames} />
    </motion.span>
  );
}

function BrailleFrame({ frames }: { frames: string[] }) {
  // Use CSS keyframe content trick — but React can't animate content via state
  // efficiently. Instead, we use a simpler approach: cycle frames via state.
  return <BrailleCycler frames={frames} />;
}

import { useEffect, useState } from "react";
function BrailleCycler({ frames }: { frames: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((x) => (x + 1) % frames.length), 120);
    return () => clearInterval(id);
  }, [frames.length]);
  return <span>{frames[i]}</span>;
}
