"use client";

import { motion } from "framer-motion";
import * as Icons from "lucide-react";
import { TOOL_DEFS, type ToolDef } from "@/lib/om/tools";
import { FluidGlass } from "./FluidGlass";
import { cn } from "@/lib/cn";

// Tool Gallery — scene 3 (z=-3). Inventory of the agent's callable tools,
// each rendered as a glass card with icon, name, description, parameters.
export function ToolGallery() {
  const byCategory = TOOL_DEFS.reduce<Record<string, ToolDef[]>>((acc, t) => {
    (acc[t.category] ??= []).push(t);
    return acc;
  }, {});

  const categories = Object.keys(byCategory);

  return (
    <div className="h-screen overflow-y-auto om-scrollbar px-6 pt-16 pb-24 pl-[300px]">
      <header className="mb-6 text-center">
        <p className="text-[10px] uppercase tracking-[0.4em] text-white/40 mb-2">
          Scene 02 / 04
        </p>
        <h2 className="text-2xl md:text-3xl font-light tracking-tight om-iridescent-text">
          Tool Gallery
        </h2>
        <p className="text-xs text-white/55 mt-2 max-w-xl mx-auto">
          Registered callable surfaces. Each tool is executable server-side via
          the harness relay, with latency telemetry streamed back in real time.
        </p>
      </header>

      <div className="mx-auto max-w-5xl space-y-6">
        {categories.map((cat, ci) => (
          <motion.div
            key={cat}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ delay: ci * 0.08, duration: 0.5 }}
          >
            <div className="flex items-center gap-3 mb-3 px-1">
              <h3 className="text-[11px] uppercase tracking-[0.3em] text-white/55">
                {cat}
              </h3>
              <div className="flex-1 h-px bg-gradient-to-r from-white/15 to-transparent" />
              <span className="text-[10px] text-white/35 font-mono">
                {byCategory[cat].length} tools
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {byCategory[cat].map((t, i) => (
                <ToolCard key={t.name} tool={t} delay={i * 0.04} />
              ))}
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function ToolCard({ tool, delay }: { tool: ToolDef; delay: number }) {
  const Icon = (Icons as Record<string, Icons.LucideIcon>)[tool.icon] ?? Icons.Box;
  const accent =
    tool.accent === "cyan" ? "#38F0D0"
    : tool.accent === "violet" ? "#B984FF"
    : tool.accent === "pink" ? "#FF6EC7"
    : "#FFC56B";

  return (
    <FluidGlass
      variant="tight"
      className="p-4 rounded-2xl group hover:-translate-y-1 transition-transform duration-300"
    >
      <div className="flex items-start gap-3 mb-3">
        <div
          className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: `${accent}1A`, border: `1px solid ${accent}33` }}
        >
          <Icon className="h-4 w-4" style={{ color: accent }} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[12px] text-white/90 truncate">{tool.name}</div>
          <div className="text-[10px] text-white/40 mt-0.5">
            {tool.latencyMs[0]}–{tool.latencyMs[1]}ms · {tool.accent}
          </div>
        </div>
      </div>
      <p className="text-[12px] leading-relaxed text-white/60 mb-3 min-h-[32px]">
        {tool.description}
      </p>
      {/* Parameters */}
      <div className="space-y-1">
        <div className="text-[9px] uppercase tracking-[0.2em] text-white/35 mb-1">
          parameters
        </div>
        {(tool.parameters.properties && Object.keys(tool.parameters.properties).length > 0) ? (
          Object.entries(tool.parameters.properties as Record<string, { type?: string }>).map(([k, v]) => (
            <div key={k} className="flex items-center justify-between text-[10px] font-mono">
              <span className="text-white/70">{k}</span>
              <span className="text-white/40">{v.type ?? "any"}</span>
            </div>
          ))
        ) : (
          <div className="text-[10px] font-mono text-white/35 italic">no params</div>
        )}
      </div>

      {/* Hover shimmer */}
      <div className="om-shimmer absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
    </FluidGlass>
  );
}
