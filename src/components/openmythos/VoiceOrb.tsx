"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { FluidGlass, IridescentRing } from "./FluidGlass";
import { useAgent } from "@/lib/om/store";
import type { AgentPhase } from "@/lib/om/types";

interface VoiceOrbProps {
  onClick?: () => void;
  active?: boolean; // mic actively recording
  className?: string;
  size?: number;
}

// Central voice-first surface. A breathing iridescent orb with a
// live waveform ring. Color & motion respond to agent phase:
//   idle       → cyan, slow breath
//   listening  → cyan, fast ripple + mic pulse
//   thinking   → violet, slow rotation
//   speaking   → pink/amber, fast ripple
//   tool-running → amber, staccato pulse
export function VoiceOrb({ onClick, active = false, size = 260 }: VoiceOrbProps) {
  const phase = useAgent((s) => s.phase);
  const micLevel = useAgent((s) => s.micLevel);
  const speakerLevel = useAgent((s) => s.speakerLevel);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Phase → accent color (uses the two-color scheme via CSS vars)
  // Read computed hex values so canvas gradients work
  const [resolvedColors, setResolvedColors] = useState({ primary: "#B984FF", secondary: "#DC143C" });
  useEffect(() => {
    const readColors = () => {
      const root = getComputedStyle(document.documentElement);
      const p = root.getPropertyValue("--om-primary").trim() || "#B984FF";
      const s = root.getPropertyValue("--om-secondary").trim() || "#DC143C";
      setResolvedColors({ primary: p, secondary: s });
    };
    readColors();
    const observer = new MutationObserver(readColors);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
    return () => observer.disconnect();
  }, []);

  const accent =
    phase === "listening" ? resolvedColors.primary
    : phase === "thinking" ? resolvedColors.primary
    : phase === "speaking" ? resolvedColors.secondary
    : phase === "tool-running" ? resolvedColors.secondary
    : phase === "error" ? "#FF6E6E"
    : resolvedColors.primary;

  // Waveform ring drawn on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const sizeCss = size;
    canvas.width = sizeCss * dpr;
    canvas.height = sizeCss * dpr;
    canvas.style.width = `${sizeCss}px`;
    canvas.style.height = `${sizeCss}px`;
    ctx.scale(dpr, dpr);

    let raf = 0;
    const samples = 96;
    const levels = new Float32Array(samples).fill(0.05);

    function draw() {
      if (!ctx || !canvas) return;
      ctx.clearRect(0, 0, sizeCss, sizeCss);
      const cx = sizeCss / 2;
      const cy = sizeCss / 2;
      const baseR = sizeCss * 0.34;

      // shift levels
      for (let i = samples - 1; i > 0; i--) levels[i] = levels[i - 1];

      // new sample: combine mic + speaker + ambient
      const env =
        (active ? micLevel * 1.4 : 0) +
        speakerLevel * 1.4 +
        0.04 + Math.random() * 0.02;
      levels[0] = Math.min(1, env);

      // outer glow
      const grad = ctx.createRadialGradient(cx, cy, baseR * 0.6, cx, cy, baseR * 1.5);
      grad.addColorStop(0, hexA(accent, 0.0));
      grad.addColorStop(0.5, hexA(accent, 0.18));
      grad.addColorStop(1, hexA(accent, 0.0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.5, 0, Math.PI * 2);
      ctx.fill();

      // waveform ring
      ctx.lineWidth = 2;
      ctx.strokeStyle = hexA(accent, 0.85);
      ctx.beginPath();
      for (let i = 0; i < samples; i++) {
        const ang = (i / samples) * Math.PI * 2 - Math.PI / 2;
        const amp = levels[i] * sizeCss * 0.07;
        const r = baseR + amp;
        const x = cx + Math.cos(ang) * r;
        const y = cy + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();

      // inner soft disc
      const inner = ctx.createRadialGradient(cx, cy, 0, cx, cy, baseR * 0.85);
      inner.addColorStop(0, hexA(accent, 0.20));
      inner.addColorStop(0.7, hexA(accent, 0.04));
      inner.addColorStop(1, hexA(accent, 0.0));
      ctx.fillStyle = inner;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 0.85, 0, Math.PI * 2);
      ctx.fill();

      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size, accent, active, micLevel, speakerLevel]);

  return (
    <div
      className="relative cursor-pointer select-none"
      style={{ width: size, height: size }}
      onClick={onClick}
      role="button"
      aria-label="Voice orb — click to talk"
    >
      {/* Outer iridescent ring (decorative) */}
      <motion.div
        className="absolute inset-0"
        animate={{ rotate: phase === "thinking" ? 360 : 0 }}
        transition={{
          duration: phase === "thinking" ? 8 : 0.6,
          repeat: phase === "thinking" ? Infinity : 0,
          ease: "linear",
        }}
      >
        <IridescentRing size="100%" className="absolute inset-0" />
      </motion.div>

      {/* Canvas waveform */}
      <canvas ref={canvasRef} className="absolute inset-0 z-10" />

      {/* Inner glass disc with breathing */}
      <motion.div
        className="absolute inset-[18%] z-20 om-glass rounded-full om-orb-breath"
        animate={{
          scale: active ? [1, 1.04, 1] : [1, 1.02, 1],
        }}
        transition={{
          duration: active ? 1.2 : 4,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      >
        {/* Center icon */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <PhaseIcon phase={phase} active={active} primary={resolvedColors.primary} secondary={resolvedColors.secondary} />
          <div className="mt-1 text-[10px] uppercase tracking-[0.25em] text-white/55">
            {active ? "listening" : phase}
          </div>
        </div>
        {/* Specular sheen */}
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            background:
              "radial-gradient(60% 40% at 30% 20%, rgba(255,255,255,0.35), transparent 60%)",
          }}
        />
      </motion.div>
    </div>
  );
}

function PhaseIcon({ phase, active, primary, secondary }: { phase: AgentPhase; active: boolean; primary: string; secondary: string }) {
  if (active || phase === "listening") {
    return (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke={primary} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <rect x="9" y="3" width="6" height="12" rx="3" fill={`${primary}2E`} />
        <path d="M5 11a7 7 0 0 0 14 0" />
        <line x1="12" y1="18" x2="12" y2="22" />
        <line x1="8" y1="22" x2="16" y2="22" />
      </svg>
    );
  }
  if (phase === "thinking") {
    return (
      <div className="flex gap-1.5">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="h-2 w-2 rounded-full"
            style={{ background: primary }}
            animate={{ opacity: [0.3, 1, 0.3], y: [0, -4, 0] }}
            transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.15, ease: "easeInOut" }}
          />
        ))}
      </div>
    );
  }
  if (phase === "speaking") {
    return (
      <div className="flex items-end gap-1">
        {[0, 1, 2, 3, 4].map((i) => (
          <motion.span
            key={i}
            className="w-1 rounded-full"
            style={{ background: secondary }}
            animate={{ height: [6, 14, 6] }}
            transition={{ duration: 0.7, repeat: Infinity, delay: i * 0.08, ease: "easeInOut" }}
          />
        ))}
      </div>
    );
  }
  if (phase === "tool-running") {
    return (
      <motion.svg
        width="28" height="28" viewBox="0 0 24 24" fill="none" stroke={secondary} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
        animate={{ rotate: 360 }}
        transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
      >
        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
      </motion.svg>
    );
  }
  if (phase === "error") {
    return (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#FF6E6E" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <line x1="12" y1="8" x2="12" y2="13" />
        <circle cx="12" cy="16.5" r="0.6" fill="#FF6E6E" />
      </svg>
    );
  }
  // idle — mythic crescent
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke={primary} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.9">
      <path d="M20 13.5A8 8 0 1 1 10.5 4a6.5 6.5 0 0 0 9.5 9.5z" fill={`${primary}1F`} />
    </svg>
  );
}

function hexA(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}
