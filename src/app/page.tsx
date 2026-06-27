"use client";

import dynamic from "next/dynamic";

// Defer the heavy harness to a client-only chunk so SSR doesn't trip on
// window/AudioContext references in deep imports.
const ZAxisScroller = dynamic(
  () => import("@/components/openmythos/ZAxisScroller").then((m) => m.ZAxisScroller),
  { ssr: false, loading: () => <BootSplash /> },
);

export default function Home() {
  return <ZAxisScroller />;
}

function BootSplash() {
  return (
    <div className="fixed inset-0 bg-[#05030C] flex flex-col items-center justify-center">
      <div className="relative h-16 w-16">
        <div
          className="absolute inset-0 rounded-full opacity-70 animate-spin"
          style={{
            background: "conic-gradient(from 0deg, var(--om-primary, #B984FF), var(--om-secondary, #DC143C), var(--om-primary, #B984FF))",
            animationDuration: "2s",
          }}
        />
        <div className="absolute inset-[3px] rounded-full bg-[#05030C] flex items-center justify-center">
          <div
            className="h-3 w-3 rounded-full"
            style={{ background: "var(--om-primary, #B984FF)", boxShadow: "0 0 16px var(--om-primary, #B984FF)" }}
          />
        </div>
      </div>
      <p className="mt-6 text-[10px] uppercase tracking-[0.4em] text-white/40">
        Spinning up harness
      </p>
    </div>
  );
}
