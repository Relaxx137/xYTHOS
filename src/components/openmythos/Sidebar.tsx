"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Activity, AlertTriangle, ChevronRight, Database, DollarSign, Shield, Zap } from "lucide-react";
import { useAgent } from "@/lib/om/store";
import { SEVERITY_COLOR } from "@/lib/agent/findings";
import { cn } from "@/lib/cn";

// Sidebar — OpenMythos terminal-style left sidebar with:
//   1. Provider status panel
//   2. Iteration budget bar
//   3. Cost panel (tokens + USD)
//   4. Findings ledger
//   5. Health check button
//
// Visible on md+ screens. Collapses to a toggle on mobile (not shown).
export function Sidebar({
  onHealthCheck,
}: {
  onHealthCheck: () => void;
}) {
  const session = useAgent((s) => s.session);
  const demoMode = useAgent((s) => s.demoMode);
  const iteration = useAgent((s) => s.iteration);
  const maxIterations = useAgent((s) => s.maxIterations);
  const budgetUsedPct = useAgent((s) => s.budgetUsedPct);
  const budgetLevel = useAgent((s) => s.budgetLevel);
  const budgetMessage = useAgent((s) => s.budgetMessage);
  const cost = useAgent((s) => s.cost);
  const totalCostUsd = useAgent((s) => s.totalCostUsd);
  const totalIn = useAgent((s) => s.totalInTokens);
  const totalOut = useAgent((s) => s.totalOutTokens);
  const findings = useAgent((s) => s.findings);
  const health = useAgent((s) => s.health);
  const phase = useAgent((s) => s.phase);

  const budgetColor =
    budgetLevel === "critical" ? "#FF4444"
    : budgetLevel === "warn" ? "#FFC56B"
    : "#38F0D0";

  const sevCounts = findings.reduce<Record<string, number>>((acc, f) => {
    acc[f.severity] = (acc[f.severity] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <aside className="om-sidebar hidden md:block">
      {/* Provider status panel */}
      <div className="om-panel mb-3" style={{ background: "rgba(80,200,120,0.04)", borderColor: "rgba(80,200,120,0.2)" }}>
        <div className="om-panel-header flex items-center gap-1.5">
          <Shield className="h-3 w-3" />
          Provider
        </div>
        <div className="space-y-1 text-[11px] font-mono">
          <Row k="provider" v={session?.provider ?? (demoMode ? "demo" : "—")} />
          <Row k="model" v={session?.model ?? "—"} />
          <Row k="tier" v={session?.freeTier ? "free" : "paid"} />
        </div>
        <button
          onClick={onHealthCheck}
          className="mt-2 w-full text-[10px] uppercase tracking-[0.15em] py-1.5 rounded border border-white/10 hover:border-white/25 hover:bg-white/5 transition-colors text-white/65"
        >
          Test Connection
        </button>
        {health && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className={cn(
              "mt-2 px-2 py-1.5 rounded text-[10px] font-mono",
              health.ok ? "bg-[#44DD44]/10 text-[#44DD44]" : "bg-[#FF4444]/10 text-[#FF4444]",
            )}
          >
            {health.ok ? "✓" : "✗"} {health.latencyMs}ms {health.detail?.slice(0, 30)}
          </motion.div>
        )}
      </div>

      {/* Budget panel */}
      <div className="om-panel mb-3">
        <div className="om-panel-header flex items-center gap-1.5">
          <Zap className="h-3 w-3" />
          Iteration Budget
        </div>
        <div className="flex items-baseline justify-between mb-2 font-mono">
          <span className="text-[11px] text-white/70">
            {iteration} / {maxIterations}
          </span>
          <span className="text-[11px]" style={{ color: budgetColor }}>
            {budgetUsedPct.toFixed(1)}%
          </span>
        </div>
        <div className="om-budget-bar">
          <motion.div
            className="om-budget-bar-fill"
            style={{ width: `${Math.min(100, budgetUsedPct)}%`, backgroundColor: budgetColor }}
            animate={{ width: `${Math.min(100, budgetUsedPct)}%` }}
          />
        </div>
        <div className="mt-1.5 text-[9px] uppercase tracking-wider text-white/35">
          phase: <span style={{ color: budgetColor }}>{phase}</span>
        </div>
        {budgetMessage && budgetLevel !== "info" && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mt-2 text-[10px] leading-relaxed flex gap-1.5"
            style={{ color: budgetColor }}
          >
            <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5" />
            <span>{budgetMessage.slice(0, 120)}</span>
          </motion.div>
        )}
      </div>

      {/* Cost panel */}
      <div className="om-panel mb-3">
        <div className="om-panel-header flex items-center gap-1.5">
          <DollarSign className="h-3 w-3" />
          Cost
        </div>
        <table className="w-full text-[10px] font-mono border-collapse">
          <thead>
            <tr className="text-white/40">
              <th className="text-left pb-1">Provider</th>
              <th className="text-right pb-1">In</th>
              <th className="text-right pb-1">Out</th>
              <th className="text-right pb-1">$</th>
            </tr>
          </thead>
          <tbody>
            {cost ? (
              <tr>
                <td className="py-0.5 text-white/70 truncate max-w-[80px]">{cost.provider}</td>
                <td className="py-0.5 text-right text-white/65">{cost.inTokens.toLocaleString()}</td>
                <td className="py-0.5 text-right text-white/65">{cost.outTokens.toLocaleString()}</td>
                <td className="py-0.5 text-right text-[#38F0D0]">{cost.costUsd.toFixed(4)}</td>
              </tr>
            ) : (
              <tr><td colSpan={4} className="py-1 text-white/30 italic">no data yet</td></tr>
            )}
            <tr className="border-t border-white/8">
              <td className="pt-1 font-semibold text-white/85">Total</td>
              <td className="pt-1 text-right text-white/85">{totalIn.toLocaleString()}</td>
              <td className="pt-1 text-right text-white/85">{totalOut.toLocaleString()}</td>
              <td className="pt-1 text-right text-[#38F0D0] font-semibold">{totalCostUsd.toFixed(4)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Findings ledger */}
      <div className="om-panel">
        <div className="om-panel-header flex items-center gap-1.5">
          <Database className="h-3 w-3" />
          Findings Ledger
        </div>
        <div className="flex items-center gap-2 mb-2 text-[10px] font-mono">
          <span className="text-white/70">Total: {findings.length}</span>
          <span className="text-white/30">·</span>
          {(["Critical", "High", "Medium", "Low", "Info"] as const).map((sev) => (
            <span
              key={sev}
              className="px-1 rounded"
              style={{ color: SEVERITY_COLOR[sev], opacity: sevCounts[sev] ? 1 : 0.35 }}
            >
              {sevCounts[sev] ?? 0}
            </span>
          ))}
        </div>
        <AnimatePresence initial={false}>
          {findings.length === 0 ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-[10px] text-white/35 italic"
            >
              No findings recorded yet. Confirmed vulnerabilities will appear here.
            </motion.div>
          ) : (
            <div className="space-y-1.5">
              {findings.map((f) => (
                <motion.div
                  key={f.id}
                  layout
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="text-[10px] font-mono leading-snug"
                >
                  <div className="flex items-center gap-1.5">
                    <span className={`om-sev om-sev-${f.severity}`}>{f.severity}</span>
                    <span className="text-white/85 font-semibold">{f.id}</span>
                  </div>
                  <div className="text-white/70 mt-0.5 truncate">{f.title}</div>
                  <div className="text-white/35 text-[9px] mt-0.5">
                    {f.cwe} · {f.location}
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer — phase activity */}
      <div className="mt-4 pt-3 border-t border-white/6 text-[9px] text-white/30 font-mono leading-relaxed">
        <div className="flex items-center gap-1">
          <Activity className="h-2.5 w-2.5" />
          <span>5-phase: PLAN→EXECUTE→REFLECT→VERIFY→DONE</span>
        </div>
        <div className="mt-1">Forward-only transitions · signature-deduped findings</div>
      </div>
    </aside>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-white/40">{k}</span>
      <span className="text-white/80 truncate max-w-[60%] text-right">{v}</span>
    </div>
  );
}
