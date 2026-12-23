/**
 * Interactive policy sandbox used by the dashboard. Pure in-memory state (no network, no keys): judges can
 * change caps, toggle revocation/expiry, and fire simulated x402 requests to see PAID vs typed REFUSED decisions
 * computed by the exact same TypeScript policy mirror the agent uses before signing a Soroban "pay".
 */
import { check, emptyUsage, explain, record, type Policy, type Reason, type Usage } from "../../policy/src/policy.ts";

export const XLM = 10_000_000n;
export const ALLOWED_PAYEE = "GAZSM6I6TP2IE6PPUOHKM7XGNNIFP65HUVOUQ4VUZM3TIE6WSZR7UUDQ";
export const UNLISTED_PAYEE = "GAXSYDVVHEIPQDYLUJEF3MWF5ZCD6Z7JSK4RMDQWJDDHQXEF3B5BFLFG";
export const SANDBOX_AGENT = "GASM6RAOAQLIE437KCQ5ENDCBO4LXKWH5CIFJ5PK4LLNHK3APYQ3IBBN";

export interface CatalogItem { id: string; label: string; payee: string; priceXlm: number }
export const CATALOG: readonly CatalogItem[] = [
  { id: "quote", label: "/api/quote", payee: ALLOWED_PAYEE, priceXlm: 1 },
  { id: "deep-research", label: "/api/deep-research", payee: ALLOWED_PAYEE, priceXlm: 2 },
  { id: "bulk-export", label: "/api/bulk-export", payee: ALLOWED_PAYEE, priceXlm: 3 },
  { id: "rogue-vendor", label: "/api/rogue-vendor (unlisted payee)", payee: UNLISTED_PAYEE, priceXlm: 1 },
];

export interface SandboxConfig {
  dailyBudgetXlm: number;
  perPaymentXlm: number;
  merchantPerDayXlm: number;
  revoked: boolean;
  expired: boolean;
}
export const DEFAULT_CONFIG: SandboxConfig = { dailyBudgetXlm: 6, perPaymentXlm: 2, merchantPerDayXlm: 5, revoked: false, expired: false };

export interface SandboxEvent {
  n: number;
  endpoint: string;
  payee: string;
  amountXlm: number;
  status: "paid" | "refused";
  reason: Reason;
  explanation: string;
  remainingTodayXlm: string;
  http: string[];
}

export interface SandboxView {
  config: SandboxConfig;
  spentTodayXlm: string;
  remainingTodayXlm: string;
  allowedPayeeTodayXlm: string;
  catalog: readonly CatalogItem[];
  events: SandboxEvent[];
}

const toStroops = (xlm: number): bigint => BigInt(Math.round(xlm * 1e7));
const fmt = (s: bigint): string => {
  const neg = s < 0n; const a = neg ? -s : s;
  const frac = (a % XLM).toString().padStart(7, "0").replace(/0+$/, "");
  return (neg ? "-" : "") + (a / XLM).toString() + (frac ? "." + frac : "");
};

function validNumber(v: unknown, name: string, min: number, max: number): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) throw new SandboxError(name + " must be a number between " + min + " and " + max);
  return v;
}

export class SandboxError extends Error {}

export class PolicySandbox {
  private config: SandboxConfig = { ...DEFAULT_CONFIG };
  private usage: Usage;
  private events: SandboxEvent[] = [];
  private readonly nowFn: () => number;
  constructor(nowFn: () => number = () => Math.floor(Date.now() / 1000)) {
    this.nowFn = nowFn;
    this.usage = emptyUsage(this.nowFn());
  }

  policy(): Policy {
    const now = this.nowFn();
    return {
      agent: SANDBOX_AGENT,
      dailyBudget: toStroops(this.config.dailyBudgetXlm),
      expiresAt: this.config.expired ? now - 1 : now + 7 * 86_400,
      merchants: [{ merchant: ALLOWED_PAYEE, perPayment: toStroops(this.config.perPaymentXlm), perDay: toStroops(this.config.merchantPerDayXlm) }],
      revoked: this.config.revoked,
    };
  }

  configure(patch: Partial<Record<keyof SandboxConfig, unknown>>): SandboxView {
    const next = { ...this.config };
    if (patch.dailyBudgetXlm !== undefined) next.dailyBudgetXlm = validNumber(patch.dailyBudgetXlm, "dailyBudgetXlm", 0, 1_000_000);
    if (patch.perPaymentXlm !== undefined) next.perPaymentXlm = validNumber(patch.perPaymentXlm, "perPaymentXlm", 0, 1_000_000);
    if (patch.merchantPerDayXlm !== undefined) next.merchantPerDayXlm = validNumber(patch.merchantPerDayXlm, "merchantPerDayXlm", 0, 1_000_000);
    for (const k of ["revoked", "expired"] as const) {
      if (patch[k] !== undefined) {
        if (typeof patch[k] !== "boolean") throw new SandboxError(k + " must be a boolean");
        next[k] = patch[k] as boolean;
      }
    }
    this.config = next;
    return this.view();
  }

  reset(): SandboxView {
    this.config = { ...DEFAULT_CONFIG };
    this.usage = emptyUsage(this.nowFn());
    this.events = [];
    return this.view();
  }

  /** Simulate one agent x402 round trip: GET -> 402 challenge -> OrbitGuard pre-check -> pay (or refuse) -> 200. */
  request(input: { endpoint?: unknown; amountXlm?: unknown; payee?: unknown }): SandboxEvent {
    const item = CATALOG.find((c) => c.id === input.endpoint);
    if (!item) throw new SandboxError("unknown endpoint; use one of " + CATALOG.map((c) => c.id).join(", "));
    const amountXlm = input.amountXlm === undefined ? item.priceXlm : validNumber(input.amountXlm, "amountXlm", -1_000_000, 1_000_000);
    const payee = input.payee === undefined ? item.payee : String(input.payee);
    const now = this.nowFn();
    const p = this.policy();
    const spend = { merchant: payee, amount: toStroops(amountXlm), at: now };
    const d = check(p, this.usage, spend);
    const http = ["GET " + item.label.split(" ")[0] + " -> 402 Payment Required (" + amountXlm + " XLM to " + payee.slice(0, 6) + "...)"];
    if (d.allowed) {
      this.usage = record(p, this.usage, spend);
      http.push("orbitguard.check -> ok, agent signs Soroban pay()", "GET with X-Payment-Proof -> 200 OK");
    } else {
      http.push("orbitguard.check -> " + d.reason + ", agent refuses to sign (nothing sent on chain)");
    }
    const ev: SandboxEvent = {
      n: this.events.length + 1,
      endpoint: item.label,
      payee,
      amountXlm,
      status: d.allowed ? "paid" : "refused",
      reason: d.reason,
      explanation: explain(d),
      remainingTodayXlm: fmt(d.remainingToday),
      http,
    };
    this.events.push(ev);
    if (this.events.length > 200) this.events.shift();
    return ev;
  }

  view(): SandboxView {
    const p = this.policy();
    const spent = this.usage.spentToday;
    return {
      config: { ...this.config },
      spentTodayXlm: fmt(spent),
      remainingTodayXlm: fmt(p.dailyBudget - spent),
      allowedPayeeTodayXlm: fmt(this.usage.perMerchantToday.get(ALLOWED_PAYEE) ?? 0n),
      catalog: CATALOG,
      events: [...this.events].reverse(),
    };
  }
}
