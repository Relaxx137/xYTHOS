"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { KeyRound, Loader2, Palette, ShieldCheck, Sparkles, X } from "lucide-react";
import { FluidGlass } from "./FluidGlass";
import { useAgent } from "@/lib/om/store";

interface Props {
  onSubmit: (key: string) => void;
  onSkip: () => void;
}

const STORAGE_KEY = "xythos5.gemini-key";
const COLOR_STORAGE = "xythos5.colorScheme";

// Preset color schemes — each is {primary, secondary, name}
const PRESETS = [
  { primary: "#B984FF", secondary: "#DC143C", name: "Lavender + Crimson" },
  { primary: "#38F0D0", secondary: "#B984FF", name: "Cyan + Lavender" },
  { primary: "#FF6EC7", secondary: "#FFC56B", name: "Pink + Amber" },
  { primary: "#4A9EFF", secondary: "#00D4AA", name: "Azure + Teal" },
  { primary: "#E0B0FF", secondary: "#FF1493", name: "Mauve + Hot Pink" },
  { primary: "#FFD700", secondary: "#FF4500", name: "Gold + Orange Red" },
  { primary: "#7FDBFF", secondary: "#0074D9", name: "Sky + Ocean" },
  { primary: "#B10DC9", secondary: "#01FF70", name: "Purple + Neon Green" },
];

// First-run onboarding. Asks for the Gemini API key.
// Persists to localStorage. Can be skipped → demo mode.
export function ApiKeyOnboarding({ onSubmit, onSkip }: Props) {
  // Initial state computed from localStorage (no effect needed)
  const [open, setOpen] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && saved.trim()) return false; // will auto-submit via effect
    } catch {}
    return true;
  });
  const [key, setKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const keyValid = useAgent((s) => s.keyValid);
  const keyError = useAgent((s) => s.keyError);
  const onboardingComplete = useAgent((s) => s.onboardingComplete);
  const setApiKey = useAgent((s) => s.setApiKey);
  const setOnboardingComplete = useAgent((s) => s.setOnboardingComplete);
  const colorScheme = useAgent((s) => s.colorScheme);
  const setColorScheme = useAgent((s) => s.setColorScheme);
  const [showCustomColors, setShowCustomColors] = useState(false);

  // Auto-submit a saved key on mount (no setState-in-effect — just calls callback)
  useEffect(() => {
    if (onboardingComplete) return;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && saved.trim()) {
        setApiKey(saved.trim());
        onSubmit(saved.trim());
      }
    } catch {}
  }, [onboardingComplete, onSubmit, setApiKey]);

  // Load saved color scheme on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(COLOR_STORAGE);
      if (saved) {
        const cs = JSON.parse(saved);
        if (cs.primary && cs.secondary) setColorScheme(cs);
      }
    } catch {}
  }, [setColorScheme]);

  // Watch for key-set response — defer setState via setTimeout to avoid
  // the cascading-render warning
  useEffect(() => {
    if (keyValid === true && submitting) {
      try { localStorage.setItem(STORAGE_KEY, key.trim()); } catch {}
      const id = setTimeout(() => {
        setOnboardingComplete(true);
        setSubmitting(false);
        setOpen(false);
      }, 0);
      return () => clearTimeout(id);
    } else if (keyValid === false && submitting) {
      const id = setTimeout(() => setSubmitting(false), 0);
      return () => clearTimeout(id);
    }
  }, [keyValid, submitting, key, setOnboardingComplete]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!key.trim()) return;
    setSubmitting(true);
    setApiKey(key.trim());
    onSubmit(key.trim());
  };

  const handleSkip = () => {
    setOnboardingComplete(true);
    setOpen(false);
    onSkip();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-6"
          style={{ background: "rgba(5,3,12,0.78)", backdropFilter: "blur(10px)" }}
        >
          <motion.div
            initial={{ scale: 0.92, y: 24, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.95, y: 12, opacity: 0 }}
            transition={{ type: "spring", stiffness: 220, damping: 24 }}
            className="w-full max-w-md"
          >
            <FluidGlass variant="default" className="rounded-3xl p-7 relative">
              {/* Decorative key icon */}
              <div className="flex justify-center mb-5">
                <div className="relative h-16 w-16">
                  <div className="om-iridescent-ring absolute inset-0 rounded-full opacity-70" />
                  <div className="absolute inset-[3px] rounded-full bg-[#05030C] flex items-center justify-center">
                    <KeyRound className="h-6 w-6 text-[#38F0D0]" />
                  </div>
                </div>
              </div>

              <h2 className="text-center text-2xl font-light tracking-tight mb-2">
                <span className="om-iridescent-text">Unlock Xythos 5</span>
              </h2>
              <p className="text-center text-sm text-white/55 mb-6 leading-relaxed">
                Provide a Google Gemini API key to enable real-time voice,
                tool calls, and live streaming. Your key is stored locally
                and sent only to your harness relay.
              </p>

              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="relative">
                  <input
                    type="password"
                    autoFocus
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    placeholder="AIzaSy…"
                    className="w-full h-12 px-4 pr-10 rounded-2xl bg-white/5 border border-white/12 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#38F0D0]/60 focus:bg-white/8 transition-colors font-mono"
                  />
                  {keyValid === true && (
                    <ShieldCheck className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#38F0D0]" />
                  )}
                </div>

                {keyValid === false && keyError && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="text-[12px] text-[#FF6E6E]/90 px-2"
                  >
                    {keyError}
                  </motion.div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={!key.trim() || submitting}
                    className="flex-1 h-11 rounded-2xl text-[#05030C] font-medium text-sm flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-110 transition-all"
                    style={{
                      background: `linear-gradient(to right, var(--om-primary), var(--om-secondary))`,
                    }}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Verifying…
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        Connect
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleSkip}
                    className="h-11 px-4 rounded-2xl om-glass-tight text-sm text-white/65 hover:text-white/90 transition-colors"
                  >
                    Skip → Demo
                  </button>
                </div>
              </form>

              {/* Color scheme picker */}
              <div className="mt-5 pt-4 border-t border-white/8">
                <div className="flex items-center gap-2 mb-3">
                  <Palette className="h-3.5 w-3.5 text-white/55" />
                  <span className="text-[11px] uppercase tracking-[0.2em] text-white/55 font-mono">
                    Iridescent Color Scheme
                  </span>
                </div>
                {/* Preset swatches */}
                <div className="grid grid-cols-4 gap-2 mb-3">
                  {PRESETS.map((preset) => {
                    const isActive = colorScheme.primary.toLowerCase() === preset.primary.toLowerCase()
                      && colorScheme.secondary.toLowerCase() === preset.secondary.toLowerCase();
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => setColorScheme(preset)}
                        className="group relative h-9 rounded-lg border transition-all overflow-hidden"
                        style={{
                          borderColor: isActive ? "rgba(255,255,255,0.5)" : "rgba(255,255,255,0.1)",
                          background: `linear-gradient(135deg, ${preset.primary}, ${preset.secondary})`,
                          boxShadow: isActive ? `0 0 16px -2px ${preset.primary}` : "none",
                        }}
                        title={preset.name}
                        aria-label={preset.name}
                      >
                        {isActive && (
                          <span className="absolute inset-0 flex items-center justify-center">
                            <span className="h-2 w-2 rounded-full bg-white shadow-lg" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {/* Custom color inputs toggle */}
                <button
                  type="button"
                  onClick={() => setShowCustomColors(!showCustomColors)}
                  className="text-[10px] uppercase tracking-wider text-white/40 hover:text-white/70 transition-colors font-mono"
                >
                  {showCustomColors ? "− Hide custom" : "+ Custom colors"}
                </button>
                {showCustomColors && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    className="flex items-center gap-3 mt-2"
                  >
                    <label className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={colorScheme.primary}
                        onChange={(e) => setColorScheme({ ...colorScheme, primary: e.target.value, name: "Custom" })}
                        className="h-8 w-8 rounded cursor-pointer bg-transparent border border-white/10"
                      />
                      <span className="text-[10px] text-white/50 font-mono">Primary</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={colorScheme.secondary}
                        onChange={(e) => setColorScheme({ ...colorScheme, secondary: e.target.value, name: "Custom" })}
                        className="h-8 w-8 rounded cursor-pointer bg-transparent border border-white/10"
                      />
                      <span className="text-[10px] text-white/50 font-mono">Secondary</span>
                    </label>
                  </motion.div>
                )}
                <p className="text-[10px] text-white/35 mt-2 font-mono">
                  {colorScheme.name}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-white/8">
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-center text-[11px] text-white/45 hover:text-[#38F0D0] transition-colors"
                >
                  Get a free key at aistudio.google.com/app/apikey →
                </a>
              </div>

              {/* Close button */}
              <button
                onClick={handleSkip}
                className="absolute top-4 right-4 h-8 w-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors"
                aria-label="Close"
              >
                <X className="h-4 w-4 text-white/55" />
              </button>
            </FluidGlass>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
