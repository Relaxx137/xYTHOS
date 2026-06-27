"use client";

import { motion } from "framer-motion";
import { Radio, Wifi } from "lucide-react";
import { FluidGlass } from "./FluidGlass";
import { XythosLogo } from "./XythosLogo";
import { useAgent } from "@/lib/om/store";
import { cn } from "@/lib/cn";

// Top HUD — fixed bar showing logo, model, phase, connection
export function HarnessHUD() {
  const connected = useAgent((s) => s.connected);
  const demoMode = useAgent((s) => s.demoMode);
  const session = useAgent((s) => s.session);
  const phase = useAgent((s) => s.phase);

  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 w-[min(720px,calc(100vw-2rem))]">
      <FluidGlass variant="pill" className="flex items-center justify-between px-3 py-1.5 rounded-full">
        {/* Left — pixel logo */}
        <div className="flex items-center gap-2 pr-3">
          <XythosLogo height={22} className="om-logo-pixel" />
        </div>

        {/* Center — model + phase */}
        <div className="hidden md:flex items-center gap-3 px-3 border-x border-white/8">
          <div className="flex items-center gap-1.5">
            <Radio className="h-3 w-3 text-[#38F0D0]" />
            <span className="text-[10px] font-mono text-white/70 truncate max-w-[220px]">
              {session?.model ?? "—"}
            </span>
          </div>
          <div className="h-3 w-px bg-white/10" />
          <div className="flex items-center gap-1.5">
            <motion.span
              className="h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor:
                  phase === "idle" ? "#888888"
                  : phase === "PLAN" ? "#38F0D0"
                  : phase === "EXECUTE" ? "#FFC56B"
                  : phase === "REFLECT" ? "#B984FF"
                  : phase === "VERIFY" ? "#FF6EC7"
                  : phase === "DONE" ? "#44DD44"
                  : "#888888",
              }}
              animate={{ opacity: phase === "idle" ? 0.4 : [0.4, 1, 0.4] }}
              transition={{ duration: 1.2, repeat: phase === "idle" ? 0 : Infinity }}
            />
            <span className="text-[10px] uppercase tracking-[0.2em] text-white/65 font-mono">
              {phase}
            </span>
          </div>
        </div>

        {/* Right — connection + demo badge */}
        <div className="flex items-center gap-2 pl-3">
          {demoMode && (
            <span className="px-2 py-0.5 rounded-full text-[9px] uppercase tracking-wider bg-[#FFC56B]/20 text-[#FFC56B] border border-[#FFC56B]/30 font-mono">
              sim
            </span>
          )}
          <div className={cn(
            "flex items-center gap-1.5 px-2 py-0.5 rounded-full",
            connected ? "bg-[#38F0D0]/15" : "bg-white/5",
          )}>
            <Wifi className={cn("h-3 w-3", connected ? "text-[#38F0D0]" : "text-white/40")} />
            <span className="text-[9px] uppercase tracking-wider text-white/65 font-mono">
              {connected ? "relay" : "offline"}
            </span>
          </div>
        </div>
      </FluidGlass>
    </div>
  );
}


