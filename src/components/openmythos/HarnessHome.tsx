"use client";

import { motion } from "framer-motion";
import { VoiceOrb } from "./VoiceOrb";
import { FluidGlass } from "./FluidGlass";
import { useAgent } from "@/lib/om/store";

// Harness Home — scene 1 (z=0). The voice-first entry surface.
export function HarnessHome({
  onOrbClick,
  recording,
}: {
  onOrbClick: () => void;
  recording: boolean;
}) {
  const phase = useAgent((s) => s.phase);
  const demoMode = useAgent((s) => s.demoMode);
  const session = useAgent((s) => s.session);

  return (
    <div className="h-screen flex flex-col items-center justify-center px-6 pt-16 pb-24">
      {/* Eyebrow */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7 }}
        className="mb-3 flex items-center gap-2"
      >
        <div className="h-px w-8 bg-gradient-to-r from-transparent to-white/30" />
        <span className="text-[10px] uppercase tracking-[0.4em] text-white/40">
          Scene 01 · Harness Entry
        </span>
        <div className="h-px w-8 bg-gradient-to-l from-transparent to-white/30" />
      </motion.div>

      {/* Title */}
      <motion.h1
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.1 }}
        className="text-center text-5xl md:text-6xl font-light tracking-tight mb-3"
      >
        <span className="om-iridescent-text">Xythos 5</span>
      </motion.h1>

      <motion.p
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.2 }}
        className="text-center text-sm text-white/55 max-w-md mb-12"
      >
        A voice-first agentic harness. Speak to summon tools, recall memory,
        and weave thought into action.
      </motion.p>

      {/* Voice orb */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.9, delay: 0.3, type: "spring" }}
        className="relative"
      >
        <VoiceOrb
          onClick={onOrbClick}
          active={recording}
          size={280}
        />
      </motion.div>

      {/* Status chips */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.5 }}
        className="mt-12 flex flex-wrap items-center justify-center gap-2"
      >
        <Chip label={session?.model?.split("-").slice(0, 3).join("-") ?? "no session"} />
        <Chip label={demoMode ? "simulated" : "gemini live"} accent={demoMode ? "#FFC56B" : "#38F0D0"} />
        <Chip label={phase} accent="#B984FF" />
        <Chip label="ptt · hold to speak" />
      </motion.div>

      {/* Ambient hint */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1, delay: 0.8 }}
        className="mt-10 text-center"
      >
        <p className="text-[11px] uppercase tracking-[0.3em] text-white/30 mb-1">
          ↓ Scroll to descend
        </p>
        <motion.div
          animate={{ y: [0, 6, 0] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
          className="mx-auto h-4 w-px bg-gradient-to-b from-white/30 to-transparent"
        />
      </motion.div>

      {/* Floating ambient cards — fluid glass surfaces that drift around the orb */}
      <FloatingShards />
    </div>
  );
}

function Chip({ label, accent = "#FFFFFF" }: { label: string; accent?: string }) {
  return (
    <FluidGlass variant="pill" className="px-3 py-1.5 rounded-full">
      <div className="flex items-center gap-1.5">
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{ backgroundColor: accent }}
        />
        <span className="text-[10px] uppercase tracking-[0.2em] text-white/65 font-mono">
          {label}
        </span>
      </div>
    </FluidGlass>
  );
}

function FloatingShards() {
  const shards = [
    { top: "18%", left: "12%", size: 80, delay: 0, accent: "#38F0D0" },
    { top: "24%", right: "14%", size: 60, delay: 0.7, accent: "#B984FF" },
    { bottom: "28%", left: "16%", size: 70, delay: 1.4, accent: "#FF6EC7" },
    { bottom: "22%", right: "12%", size: 90, delay: 2.1, accent: "#FFC56B" },
  ];
  return (
    <>
      {shards.map((s, i) => (
        <motion.div
          key={i}
          className="fixed pointer-events-none hidden md:block z-0"
          style={{
            top: s.top,
            bottom: s.bottom,
            left: s.left,
            right: s.right,
          }}
          initial={{ opacity: 0, y: 20 }}
          animate={{
            opacity: [0, 0.6, 0.4, 0.6],
            y: [20, 0, -10, 0],
            rotate: [0, 2, -2, 0],
          }}
          transition={{
            duration: 12,
            repeat: Infinity,
            delay: s.delay,
            ease: "easeInOut",
          }}
        >
          <FluidGlass
            variant="tight"
            className="rounded-2xl flex items-center justify-center"
            style={{ width: s.size, height: s.size * 0.66 }}
          >
            <div
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: s.accent, boxShadow: `0 0 16px ${s.accent}` }}
            />
          </FluidGlass>
        </motion.div>
      ))}
    </>
  );
}
