"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { CosmicBackground } from "./CosmicBackground";
import { HarnessHUD } from "./HarnessHUD";
import { Sidebar } from "./Sidebar";
import { PhaseIndicator } from "./PhaseIndicator";
import { LandingOverlay } from "./LandingOverlay";
import { ChatStream } from "./ChatStream";
import { ToolGallery } from "./ToolGallery";
import { MemoryCore } from "./MemoryCore";
import { VoiceOrb } from "./VoiceOrb";
import { ApiKeyOnboarding } from "./ApiKeyOnboarding";
import { LCornerInput } from "./LCornerInput";
import { useLiveSession } from "@/hooks/use-live-session";
import { useAudioRecorder } from "@/hooks/use-audio-recorder";
import { useAudioPlayer } from "@/hooks/use-audio-player";
import { useAgent } from "@/lib/om/store";

// ─────────────────────────────────────────────────────────────
// Z-axis scroller — TRUE 3D card stack.
//   Scene 1: Audit Workspace (sidebar + phase + chat stream)
//   Scene 2: Tool Gallery
//   Scene 3: Memory Core
//   Scene 4: Voice Orb (secondary voice surface)
// ─────────────────────────────────────────────────────────────

const SCENE_COUNT = 4;

export function ZAxisScroller() {
  const live = useLiveSession();
  const player = useAudioPlayer();
  const agent = useAgent();
  const colorScheme = useAgent((s) => s.colorScheme);
  const setColorScheme = useAgent((s) => s.setColorScheme);
  const [text, setText] = useState("");
  const [recording, setActive] = useState(false);
  const [activeScene, setActiveScene] = useState(0);

  // Apply saved color scheme on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem("xythos5.colorScheme");
      if (saved) {
        const cs = JSON.parse(saved);
        if (cs.primary && cs.secondary) setColorScheme(cs);
      }
    } catch {}
  }, [setColorScheme]);

  const recorder = useAudioRecorder({
    enabled: recording,
    onChunk: (b64) => live.sendAudio(b64),
  });

  const handleKeySubmit = useCallback((key: string) => {
    live.setKey(key);
    setTimeout(() => live.start(), 350);
  }, [live]);

  const handleSkip = useCallback(() => {
    live.start();
  }, [live]);

  useEffect(() => {
    if (!agent.connected) return;
    const t = setInterval(() => agent.tick(), 1000);
    return () => clearInterval(t);
  }, [agent.connected, agent]);

  const onPTTDown = useCallback(async () => {
    if (!agent.connected) return;
    player.flush();
    live.interrupt();
    await recorder.start();
    setActive(true);
  }, [agent.connected, player, live, recorder]);

  const onPTTUp = useCallback(() => {
    recorder.stop();
    setActive(false);
  }, [recorder]);

  const onSubmitText = useCallback((t: string) => {
    agent.appendTranscript("in", t, false);
    live.sendText(t);
  }, [agent, live]);

  const onHealthCheck = useCallback(() => {
    live.healthCheck();
  }, [live]);

  return (
    <>
      <CosmicBackground />
      <HarnessHUD />

      <ApiKeyOnboarding onSubmit={handleKeySubmit} onSkip={handleSkip} />

      {/* Persistent sidebar — visible across all scenes */}
      <Sidebar onHealthCheck={onHealthCheck} />

      {/* Scroll container — one viewport per card */}
      <div style={{ height: `${SCENE_COUNT * 100}vh`, position: "relative" }}>
        <div
          className="sticky top-0 overflow-hidden"
          style={{
            height: "100vh",
            perspective: "1600px",
            perspectiveOrigin: "50% 25%",
            transformStyle: "preserve-3d",
          }}
        >
          <CardStack activeScene={activeScene} setActiveScene={setActiveScene}>
            {/* Scene 1 — Voice Orb (entry surface) */}
            <VoiceScene onOrbClick={onPTTDown} recording={recording} />
            {/* Scene 2 — Audit Workspace */}
            <AuditWorkspace
              onPTTDown={onPTTDown}
              recording={recording}
            />
            {/* Scene 3 — Tool Gallery */}
            <ToolGallery />
            {/* Scene 4 — Memory Core */}
            <MemoryCore />
          </CardStack>
        </div>
      </div>

      <SceneRail active={activeScene} total={SCENE_COUNT} />

      <LCornerInput
        onPTTDown={onPTTDown}
        onPTTUp={onPTTUp}
        onSubmitText={onSubmitText}
        text={text}
        setText={setText}
        recording={recording}
      />
    </>
  );
}

// ── Scene 1: Voice Orb (entry surface) ───────────────────────
function VoiceScene({
  onOrbClick,
  recording,
}: {
  onOrbClick: () => void;
  recording: boolean;
}) {
  return (
    <div className="h-screen flex flex-col items-center justify-center pl-0 md:pl-[280px] pt-16 pb-24">
      <header className="text-center mb-8">
        <p className="text-[10px] uppercase tracking-[0.4em] text-white/40 mb-2">
          Scene 01 / 04
        </p>
        <h2 className="text-2xl md:text-3xl font-light tracking-tight om-iridescent-text">
          Voice Channel
        </h2>
        <p className="text-xs text-white/55 mt-2 max-w-md">
          Push-to-talk surface. Mic audio streams as 16kHz PCM to the relay;
          model voice returns as 24kHz PCM with barge-in support.
        </p>
      </header>
      <VoiceOrb onClick={onOrbClick} active={recording} size={260} />
    </div>
  );
}

// ── Scene 2: Audit Workspace ─────────────────────────────────
function AuditWorkspace({
  onPTTDown,
  recording,
}: {
  onPTTDown: () => void;
  recording: boolean;
}) {
  return (
    <div className="h-screen flex flex-col pl-0 md:pl-[280px] pt-14 pb-20 pr-4">
      {/* Phase indicator strip */}
      <div className="mx-auto w-full max-w-4xl mb-1.5">
        <div className="om-glass-pill rounded-lg px-2 py-1 flex items-center justify-between flex-wrap gap-2">
          <PhaseIndicator />
          <div className="text-[10px] uppercase tracking-[0.2em] text-white/35 font-mono pr-2">
            scene 02 / 04 · audit
          </div>
        </div>
      </div>

      {/* Chat stream — main surface */}
      <div className="mx-auto w-full max-w-4xl flex-1 min-h-0 relative">
        <LandingOverlay />
        <ChatStream className="h-full min-h-0" />
      </div>
    </div>
  );
}

// ── Card stack ───────────────────────────────────────────────
// TRUE deck-of-cards: only the active card is visible. Each card has an
// OPAQUE background so it completely covers any card beneath it. As you
// scroll, the active card lifts up + tilts back + fades, revealing the
// next card that was hidden underneath.
function CardStack({
  children,
  activeScene,
  setActiveScene,
}: {
  children: React.ReactNode[];
  activeScene: number;
  setActiveScene: (n: number) => void;
}) {
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const vh = window.innerHeight;
      const p = vh > 0 ? window.scrollY / vh : 0;
      setScrollProgress(p);
      setActiveScene(Math.round(p));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, [setActiveScene]);

  const cards = children;

  return (
    <div className="relative h-full w-full" style={{ transformStyle: "preserve-3d" }}>
      {cards.map((child, i) => {
        const d = i - scrollProgress; // distance from active

        let translateY = 0;
        let translateZ = 0;
        let rotateX = 0;
        let opacity = 1;
        let visibility: "visible" | "hidden" = "visible";
        let pointerEvents: "auto" | "none" = "auto";

        if (d <= -1) {
          // Fully past — lifted up, tilted back, invisible
          translateY = -65;
          translateZ = -380;
          rotateX = -52;
          opacity = 0;
          visibility = "hidden";
          pointerEvents = "none";
        } else if (d < 0) {
          // Leaving — lifting up, tilting back, fading
          translateY = d * 65;
          translateZ = d * 380;
          rotateX = d * 52;
          opacity = Math.max(0, 1 + d * 1.2);
          pointerEvents = "none";
        } else if (d === 0 || (d > -0.01 && d < 0.01)) {
          // Active — flat, on top, fully visible
          translateY = 0;
          translateZ = 0;
          rotateX = 0;
          opacity = 1;
          pointerEvents = "auto";
        } else if (d < 1) {
          // Upcoming — hidden directly beneath the active card.
          // Opaque background covers it. As active card lifts, this is revealed.
          translateY = 0;
          translateZ = -1; // slightly behind active
          rotateX = 0;
          opacity = 1; // opaque, but covered by active card on top
          pointerEvents = "none";
        } else {
          // Further upcoming — deeper in the stack, completely hidden
          translateY = 0;
          translateZ = -2;
          rotateX = 0;
          opacity = 1;
          visibility = "hidden"; // don't render until adjacent
          pointerEvents = "none";
        }

        const zIndex = Math.round(1000 - Math.abs(d) * 100);

        return (
          <div
            key={i}
            className="absolute inset-0 h-full w-full"
            style={{
              transform: `translateY(${translateY}vh) translateZ(${translateZ}px) rotateX(${rotateX}deg)`,
              opacity,
              visibility,
              zIndex,
              transformOrigin: "center top",
              pointerEvents,
              willChange: "transform, opacity",
              // OPAQUE background — this is what hides cards beneath
              background: "#05030C",
            }}
          >
            <div className="h-full w-full overflow-hidden relative">
              {child}
            </div>
          </div>
        );
      })}

      {/* Iridescent edge glow at top of stack */}
      <div
        className="absolute top-0 left-0 right-0 h-px pointer-events-none"
        style={{
          background:
            "linear-gradient(90deg, transparent, var(--om-primary), var(--om-secondary), transparent)",
          zIndex: 2000,
        }}
      />
    </div>
  );
}

// ── Scene rail ───────────────────────────────────────────────
function SceneRail({ active, total }: { active: number; total: number }) {
  const labels = ["Voice", "Audit", "Tools", "Core"];
  return (
    <div className="fixed left-[280px] top-1/2 -translate-y-1/2 z-40 hidden md:flex flex-col gap-3 items-start ml-2">
      {labels.slice(0, total).map((l, i) => (
        <a
          key={l}
          href="#"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: i * window.innerHeight, behavior: "smooth" });
          }}
          className="group flex items-center gap-2"
        >
          <motion.span
            className="rounded-full"
            animate={{
              height: active === i ? 24 : 8,
              backgroundColor:
                active === i ? "#38F0D0" : "rgba(255,255,255,0.25)",
            }}
            style={{ width: 3 }}
          />
          <span
            className={`text-[10px] uppercase tracking-[0.2em] font-mono transition-colors ${
              active === i
                ? "text-white/85"
                : "text-white/30 group-hover:text-white/55"
            }`}
          >
            {l}
          </span>
        </a>
      ))}
    </div>
  );
}
