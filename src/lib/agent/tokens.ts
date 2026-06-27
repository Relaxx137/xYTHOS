// Token + cost tracker — ported from Python providers.py TokenTracker

export interface UsageEntry {
  provider: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  ts: number;
}

// Per-provider per-1M-token USD pricing (approximate, as of 2025-2026).
// Used only for cost estimation in the UI.
const PRICING: Record<string, { in: number; out: number }> = {
  gemini: { in: 0.50, out: 2.00 },      // 2.5 Flash native audio
  anthropic: { in: 3.00, out: 15.00 },  // Claude Sonnet
  openai: { in: 2.50, out: 10.00 },     // GPT-4o
  openrouter: { in: 2.50, out: 10.00 },
  groq: { in: 0.59, out: 0.79 },
  // fallback
  default: { in: 1.00, out: 4.00 },
};

export class TokenTracker {
  private entries: UsageEntry[] = [];

  addUsage(provider: string, model: string, opts: { inputTokens: number; outputTokens: number }) {
    this.entries.push({
      provider,
      model,
      input_tokens: opts.inputTokens,
      output_tokens: opts.outputTokens,
      ts: Date.now(),
    });
  }

  estimateInputTokens(messages: { role: string; content?: unknown }[]): number {
    let chars = 0;
    for (const m of messages) {
      if (typeof m.content === "string") chars += m.content.length;
    }
    return Math.max(1, Math.floor(chars / 4));
  }

  totalTokens(): { in: number; out: number } {
    let inT = 0, outT = 0;
    for (const e of this.entries) {
      inT += e.input_tokens;
      outT += e.output_tokens;
    }
    return { in: inT, out: outT };
  }

  totalCostUsd(): number {
    let cost = 0;
    for (const e of this.entries) {
      const p = PRICING[e.provider] ?? PRICING.default;
      cost += (e.input_tokens / 1_000_000) * p.in;
      cost += (e.output_tokens / 1_000_000) * p.out;
    }
    return cost;
  }

  summary(): { byProvider: Record<string, { in: number; out: number; cost: number }>; total: { in: number; out: number; cost: number } } {
    const byProvider: Record<string, { in: number; out: number; cost: number }> = {};
    let totalIn = 0, totalOut = 0, totalCost = 0;
    for (const e of this.entries) {
      const key = `${e.provider}/${e.model}`;
      if (!byProvider[key]) byProvider[key] = { in: 0, out: 0, cost: 0 };
      byProvider[key].in += e.input_tokens;
      byProvider[key].out += e.output_tokens;
      const p = PRICING[e.provider] ?? PRICING.default;
      byProvider[key].cost += (e.input_tokens / 1_000_000) * p.in + (e.output_tokens / 1_000_000) * p.out;
      totalIn += e.input_tokens;
      totalOut += e.output_tokens;
      totalCost += byProvider[key].cost;
    }
    return { byProvider, total: { in: totalIn, out: totalOut, cost: totalCost } };
  }

  summaryMd(): string {
    const s = this.summary();
    const lines: string[] = [
      "| Provider | In | Out | Cost |",
      "| --- | ---: | ---: | ---: |",
    ];
    for (const [key, v] of Object.entries(s.byProvider)) {
      lines.push(`| \`${key}\` | ${v.in.toLocaleString()} | ${v.out.toLocaleString()} | $${v.cost.toFixed(4)} |`);
    }
    lines.push(`| **Total** | **${s.total.in.toLocaleString()}** | **${s.total.out.toLocaleString()}** | **$${s.total.cost.toFixed(4)}** |`);
    return lines.join("\n");
  }

  reset() {
    this.entries = [];
  }
}
