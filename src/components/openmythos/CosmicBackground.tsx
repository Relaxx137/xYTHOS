"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";

// Convert hex (#RRGGBB) or rgba() string to rgba(r,g,b,a)
function hexToRgba(color: string, alpha: number): string {
  const c = color.trim();
  if (c.startsWith("rgba")) {
    // Already rgba — replace alpha
    return c.replace(/rgba\(([^)]+)\)/, (_, vals) => {
      const parts = vals.split(",").map((v: string) => v.trim());
      return `rgba(${parts[0]},${parts[1]},${parts[2]},${alpha})`;
    });
  }
  if (c.startsWith("rgb")) {
    const parts = c.match(/\d+/g);
    if (parts && parts.length >= 3) return `rgba(${parts[0]},${parts[1]},${parts[2]},${alpha})`;
  }
  // Hex
  const h = c.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

// Deep cosmic backdrop with drifting nebula gradients + film grain.
// Persists across all scenes (fixed full-screen layer behind everything).
export function CosmicBackground() {
  // Read the two-color scheme from CSS variables (set by setColorScheme)
  const [colors, setColors] = useState({ primary: "rgba(185,132,255,1)", secondary: "rgba(220,20,60,1)" });

  useEffect(() => {
    const readColors = () => {
      const root = getComputedStyle(document.documentElement);
      const p = root.getPropertyValue("--om-primary").trim();
      const s = root.getPropertyValue("--om-secondary").trim();
      if (p && s) {
        setColors({
          primary: hexToRgba(p, 1),
          secondary: hexToRgba(s, 1),
        });
      }
    };
    readColors();
    // Re-read when CSS vars change (color scheme updated)
    const observer = new MutationObserver(readColors);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
    return () => observer.disconnect();
  }, []);

  return (
    <div className="fixed inset-0 -z-10 overflow-hidden bg-[#05030C]">
      {/* Base radial */}
      <div
        className="absolute inset-0"
        style={{
          background:
            `radial-gradient(80% 60% at 50% 8%, ${hexToRgba(colors.primary, 0.16)} 0%, transparent 55%),` +
            `radial-gradient(60% 50% at 85% 95%, ${hexToRgba(colors.secondary, 0.10)} 0%, transparent 55%),` +
            `radial-gradient(70% 60% at 12% 85%, ${hexToRgba(colors.secondary, 0.08)} 0%, transparent 55%)`,
        }}
      />

      {/* Slow drifting blobs */}
      <motion.div
        className="absolute -top-32 -left-24 h-[520px] w-[520px] rounded-full"
        style={{
          background: `radial-gradient(circle, ${hexToRgba(colors.primary, 0.32)}, transparent 70%)`,
          filter: "blur(60px)",
        }}
        animate={{ x: [0, 80, 0], y: [0, 40, 0], scale: [1, 1.1, 1] }}
        transition={{ duration: 26, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute top-1/3 -right-32 h-[600px] w-[600px] rounded-full"
        style={{
          background: `radial-gradient(circle, ${hexToRgba(colors.secondary, 0.22)}, transparent 70%)`,
          filter: "blur(80px)",
        }}
        animate={{ x: [0, -60, 0], y: [0, 60, 0], scale: [1, 1.15, 1] }}
        transition={{ duration: 32, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute bottom-0 left-1/4 h-[480px] w-[480px] rounded-full"
        style={{
          background: `radial-gradient(circle, ${hexToRgba(colors.primary, 0.18)}, transparent 70%)`,
          filter: "blur(70px)",
        }}
        animate={{ x: [0, 40, 0], y: [0, -50, 0], scale: [1, 1.1, 1] }}
        transition={{ duration: 28, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Star field — sparse, twinkling */}
      <Stars />

      {/* Grain */}
      <div className="om-noise absolute inset-0" />

      {/* Vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(120% 100% at 50% 50%, transparent 55%, rgba(0,0,0,0.65) 100%)",
        }}
      />
    </div>
  );
}

function Stars() {
  // Deterministic pseudo-random stars so they don't reflow
  const stars = Array.from({ length: 60 }, (_, i) => {
    const seed = i * 9301 + 49297;
    const x = ((seed % 233280) / 233280) * 100;
    const y = (((seed * 7) % 233280) / 233280) * 100;
    const size = 0.6 + (((seed * 13) % 100) / 100) * 1.4;
    const delay = (i % 7) * 0.4;
    return { x, y, size, delay, i };
  });
  return (
    <div className="absolute inset-0">
      {stars.map((s) => (
        <motion.span
          key={s.i}
          className="absolute rounded-full bg-white"
          style={{
            left: `${s.x}%`,
            top: `${s.y}%`,
            width: s.size,
            height: s.size,
            opacity: 0.4,
          }}
          animate={{ opacity: [0.2, 0.8, 0.2] }}
          transition={{
            duration: 3 + (s.i % 5),
            repeat: Infinity,
            delay: s.delay,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
  );
}
