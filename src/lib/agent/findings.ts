// FindingsLedger — ported from Python memory.py
// Append-or-update ledger of confirmed vulnerabilities, deduped by signature.

export type Severity = "Critical" | "High" | "Medium" | "Low" | "Info";

export interface Finding {
  id: string;
  title: string;
  cwe: string;
  severity: Severity;
  cvss_vector: string;
  location: string;       // file:line — symbol
  mechanism: string;
  poc: string;
  impact: string;
  patch: string;
  verification: string;
  finding_type: "vuln" | "info";
  signature: string;
  created_at: number;
  updated_at: number;
}

// Stable dedup signature. Two findings with the same signature are the
// same vulnerability across iterations.
export function findingSignature(location: string, cwe: string, mechanism: string): string {
  const raw = `${location}|${cwe}|${mechanism.trim().slice(0, 200)}`.toLowerCase();
  // SHA-1 via Web Crypto (server-side relay) or simple hash for client display
  // We use a deterministic 16-char hash from a simple FNV-1a variant since
  // the relay may not have crypto.subtle synchronously.
  let h1 = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    h1 ^= raw.charCodeAt(i);
    h1 = (h1 * 0x01000193) >>> 0;
  }
  return h1.toString(16).padStart(8, "0") + (h1 >>> 8).toString(16).padStart(8, "0").slice(0, 8);
}

export class FindingsLedger {
  private byId = new Map<string, Finding>();
  private bySig = new Map<string, string>(); // sig → id
  private counter = 0;

  record(input: {
    title: string;
    cwe?: string;
    severity?: Severity;
    cvss_vector?: string;
    location?: string;
    mechanism?: string;
    poc?: string;
    impact?: string;
    patch?: string;
    verification?: string;
    finding_type?: "vuln" | "info";
  }): Finding {
    const cwe = input.cwe ?? "";
    const severity = input.severity ?? "Info";
    const location = input.location ?? "";
    const mechanism = input.mechanism ?? "";
    const findingType = input.finding_type ?? "vuln";
    const sig = findingSignature(location, cwe, mechanism);

    const existingId = this.bySig.get(sig);
    if (existingId) {
      const f = this.byId.get(existingId)!;
      // Merge — input overrides existing where provided
      f.title = input.title || f.title;
      f.cwe = cwe || f.cwe;
      f.severity = (input.severity && input.severity !== "Info") ? input.severity : f.severity;
      f.cvss_vector = input.cvss_vector || f.cvss_vector;
      f.location = location || f.location;
      f.mechanism = mechanism || f.mechanism;
      f.poc = input.poc || f.poc;
      f.impact = input.impact || f.impact;
      f.patch = input.patch || f.patch;
      f.verification = input.verification || f.verification;
      f.updated_at = Date.now();
      return f;
    }

    this.counter += 1;
    const prefix = findingType === "vuln" ? "VULN" : "INFO";
    const id = `${prefix}-${String(this.counter).padStart(3, "0")}`;
    const now = Date.now();
    const f: Finding = {
      id,
      title: input.title,
      cwe,
      severity,
      cvss_vector: input.cvss_vector ?? "",
      location,
      mechanism,
      poc: input.poc ?? "",
      impact: input.impact ?? "",
      patch: input.patch ?? "",
      verification: input.verification ?? "",
      finding_type: findingType,
      signature: sig,
      created_at: now,
      updated_at: now,
    };
    this.byId.set(id, f);
    this.bySig.set(sig, id);
    return f;
  }

  all(): Finding[] {
    return Array.from(this.byId.values());
  }

  summary() {
    const counts: Record<Severity, number> = {
      Critical: 0, High: 0, Medium: 0, Low: 0, Info: 0,
    };
    for (const f of this.byId.values()) {
      counts[f.severity] = (counts[f.severity] ?? 0) + 1;
    }
    return {
      total: Array.from(this.byId.values()).length,
      by_severity: counts,
      findings: Array.from(this.byId.values()).map((f) => ({ ...f })),
    };
  }

  clear() {
    this.byId.clear();
    this.bySig.clear();
    this.counter = 0;
  }
}

// ── Severity → icon/color mapping ────────────────────────────
export const SEVERITY_ICON: Record<Severity, string> = {
  Critical: "🔴",
  High: "🟠",
  Medium: "🟡",
  Low: "🟢",
  Info: "⚪",
};

export const SEVERITY_COLOR: Record<Severity, string> = {
  Critical: "#FF4444",
  High: "#FF8800",
  Medium: "#FFC400",
  Low: "#44DD44",
  Info: "#888888",
};
