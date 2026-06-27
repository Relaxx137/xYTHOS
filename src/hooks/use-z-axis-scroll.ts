"use client";

import { useEffect, useRef, useState } from "react";
import Lenis from "lenis";
import { useMotionValueEvent, useScroll, useTransform, MotionValue } from "framer-motion";

export interface ZAxisScene {
  id: string;
  label: string;
  // 0..1 scroll progress where this scene is "active"
  enter: number;
  exit: number;
}

// Drives Lenis smooth scroll and exposes a global scroll progress 0..1
// plus per-scene transforms. Scenes are stacked along the z-axis: each
// scene scales + translates + fades based on scroll progress.
export function useZAxisScroll(scenes: ZAxisScene[], totalVh = 4) {
  const lenisRef = useRef<Lenis | null>(null);
  const [progress, setProgress] = useState(0); // 0..1
  const [activeScene, setActiveScene] = useState(0);

  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.15,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      syncTouch: false,
      touchMultiplier: 1.5,
    });
    lenisRef.current = lenis;

    let raf = 0;
    function loop(time: number) {
      lenis.raf(time);
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);

    const onScroll = () => {
      const max = document.body.scrollHeight - window.innerHeight;
      const p = max > 0 ? window.scrollY / max : 0;
      setProgress(p);
      // find active scene
      const idx = scenes.findIndex(
        (s, i) => p >= s.enter && p < s.exit + (i === scenes.length - 1 ? 0.001 : 0),
      );
      setActiveScene(idx === -1 ? scenes.length - 1 : idx);
    };
    lenis.on("scroll", onScroll);
    onScroll();

    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [scenes]);

  // Per-scene transform: how each scene should look given the global progress.
  // Returns { scale, z, opacity, blur } for the scene at index i.
  function sceneTransform(i: number) {
    const s = scenes[i];
    // Distance from active: 0 = active, negative = behind, positive = ahead
    const cp = progress;
    const local = (cp - s.enter) / Math.max(0.001, s.exit - s.enter); // -?..1+?
    // Scene is "active" when local is in [0, 1].
    // Behind (local > 1) → scale down + push back + fade
    // Ahead (local < 0) → scale up slightly + push forward + fade
    const d = Math.max(-1, Math.min(1, local * 2 - 0.5));
    const scale = 1 - Math.abs(d) * 0.18;
    const z = -Math.abs(d) * 280; // px translateZ (visualized via scale + blur)
    const opacity = 1 - Math.abs(d) * 1.4;
    const blur = Math.abs(d) * 8; // px
    return { scale, z, opacity, blur, local };
  }

  return { progress, activeScene, sceneTransform, lenis: lenisRef };
}

// Hook for components that want to read scroll progress directly
export function useScrollProgress(): MotionValue<number> {
  const { scrollYProgress } = useScroll();
  return scrollYProgress;
}

export { useScroll, useTransform, useMotionValueEvent };
