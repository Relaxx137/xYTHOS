"use client";

import { motion } from "framer-motion";
import { useAgent } from "@/lib/om/store";
import type { AgentPhase } from "@/lib/om/types";
import { cn } from "@/lib/cn";

const ALL_PHASES: AgentPhase[] = ["PLAN", "EXECUTE", "REFLECT", "VERIFY", "DONE"];

// Phase indicator — shows the 5-phase state machine as a row of chips.
// The active phase glows. Past phases are dimmed. Future phases are outlined.
export function PhaseIndicator() {
  const phase = useAgent((s) => s.phase);
  const iteration = useAgent((s) => s.iteration);
  const budgetUsedPct = useAgent((s) => s.budgetUsedPct);

  // If phase is "idle" or "INIT", don't render the row
  if (phase === "idle" || phase === "INIT") {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5">
        <span className="text-[10px] uppercase tracking-[0.2em] text-white/35">
          awaiting first message
        </span>
      </div>
    );
  }

  const activeIdx = ALL_PHASES.indexOf(phase);

  return (
    <div className="flex items-center gap-1.5 px-3 py-1.5 flex-wrap">
      {ALL_PHASES.map((p, i) => {
        const isActive = p === phase;
        const isPast = activeIdx >= 0 && i < activeIdx;
        const isFuture = activeIdx >= 0 && i > activeIdx;
        return (
          <motion.div
            key={p}
            layout
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.25, delay: i * 0.04 }}
            className={cn("om-phase-chip")}
            data-phase={p}
            data-active={isActive}
            style={{
              opacity: isFuture ? 0.45 : 1,
            }}
          >
            {isPast && <span className="text-[8px]">✓</span>}
            <span>{p}</span>
            {isActive && (
              <motion.span
                className="ml-1 inline-block"
                animate={{ opacity: [1, 0.3, 1] }}
                transition={{ duration: 1, repeat: Infinity }}
              >
                ●
              </motion.span>
            )}
          </motion.div>
        );
      })}
      <div className="ml-2 flex items-center gap-2 text-[10px] text-white/40 font-mono">
        <span>iter {iteration}</span>
        <span>·</span>
        <span>{budgetUsedPct.toFixed(1)}%</span>
      </div>
    </div>
  );
}
