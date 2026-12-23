/**
 * OrbitGuard spending policy: the same rules the Soroban contract enforces on chain, mirrored in TypeScript so an
 * agent can pre-check a payment (and explain a refusal) before it signs anything, and so the dashboard can
 * show why a payment was refused. Amounts are integers in the token's smallest unit (stroops for XLM), as bigint.
 */
export type Reason =
  | "ok"
  | "no_grant"
  | "revoked"
  | "expired"
  | "merchant_not_allowed"
  | "over_per_payment_cap"
  | "over_merchant_daily_cap"
  | "over_daily_budget"
  | "non_positive_amount";

export interface MerchantRule {
  /** Stellar address (G... or C...) of the payee. */
  merchant: string;
  /** Max per single payment to this merchant. */
  perPayment: bigint;
  /** Max per day (rolling day window, see DAY_SECONDS) to this merchant. */
  perDay: bigint;
}

export interface Policy {
  agent: string;
  /** Total the agent may spend per day across all merchants. */
  dailyBudget: bigint;
  /** Unix seconds after which the grant is dead. */
  expiresAt: number;
  merchants: MerchantRule[];
  revoked: boolean;
}

export interface Spend { merchant: string; amount: bigint; at: number }

export interface Usage {
  /** Start (unix seconds) of the current day window. */
  dayStart: number;
  spentToday: bigint;
  perMerchantToday: Map<string, bigint>;
}

export const DAY_SECONDS = 86_400;

export function emptyUsage(now: number): Usage {
  return { dayStart: dayStartFor(now), spentToday: 0n, perMerchantToday: new Map() };
}

/** Day windows are aligned to UTC midnight so the contract (ledger timestamp) and the client agree. */
export function dayStartFor(now: number): number {
  return Math.floor(now / DAY_SECONDS) * DAY_SECONDS;
}

/** Roll the usage window forward if `now` is in a later day. Returns a new object (never mutates). */
export function rolled(u: Usage, now: number): Usage {
  const ds = dayStartFor(now);
  return ds > u.dayStart ? emptyUsage(now) : u;
}

export interface Decision { allowed: boolean; reason: Reason; remainingToday: bigint }

export function check(p: Policy, usage: Usage, s: Spend): Decision {
  const u = rolled(usage, s.at);
  const remainingToday = p.dailyBudget - u.spentToday;
  const no = (reason: Reason): Decision => ({ allowed: false, reason, remainingToday });
  if (s.amount <= 0n) return no("non_positive_amount");
  if (p.revoked) return no("revoked");
  if (s.at >= p.expiresAt) return no("expired");
  const rule = p.merchants.find((m) => m.merchant === s.merchant);
  if (!rule) return no("merchant_not_allowed");
  if (s.amount > rule.perPayment) return no("over_per_payment_cap");
  const merchantToday = u.perMerchantToday.get(s.merchant) ?? 0n;
  if (merchantToday + s.amount > rule.perDay) return no("over_merchant_daily_cap");
  if (u.spentToday + s.amount > p.dailyBudget) return no("over_daily_budget");
  return { allowed: true, reason: "ok", remainingToday: remainingToday - s.amount };
}

/** Apply an allowed spend to usage (pure). Throws if the spend is not allowed, mirroring the contract panic. */
export function record(p: Policy, usage: Usage, s: Spend): Usage {
  const d = check(p, usage, s);
  if (!d.allowed) throw new Error(`orbitguard: refused (${d.reason})`);
  const u = rolled(usage, s.at);
  const per = new Map(u.perMerchantToday);
  per.set(s.merchant, (per.get(s.merchant) ?? 0n) + s.amount);
  return { dayStart: u.dayStart, spentToday: u.spentToday + s.amount, perMerchantToday: per };
}

/** Human-readable refusal, used by the agent CLI and the dashboard. */
export function explain(d: Decision): string {
  switch (d.reason) {
    case "ok": return "allowed";
    case "no_grant": return "this agent has no grant";
    case "revoked": return "the owner revoked this agent's grant";
    case "expired": return "the grant has expired";
    case "merchant_not_allowed": return "this payee is not on the allow-list";
    case "over_per_payment_cap": return "amount is above the per-payment cap for this payee";
    case "over_merchant_daily_cap": return "this payee's daily cap would be exceeded";
    case "over_daily_budget": return "the agent's daily budget would be exceeded";
    case "non_positive_amount": return "amount must be positive";
  }
}

/** Soroban contract error codes (OrbitGuardError in contracts/orbitguard/src/lib.rs) mapped to the typed reasons above. */
export const CONTRACT_ERROR_REASONS: Readonly<Record<number, Reason>> = {
  2: "no_grant",
  3: "revoked",
  4: "expired",
  5: "merchant_not_allowed",
  6: "over_per_payment_cap",
  7: "over_merchant_daily_cap",
  8: "over_daily_budget",
  9: "non_positive_amount",
};

/** Parse "Error(Contract, #6)" (stellar-cli / RPC simulation output) into a typed reason, or null. */
export function reasonFromContractError(text: string): Reason | null {
  const m = /Error\(Contract,\s*#(\d+)\)/.exec(text);
  if (!m) return null;
  return CONTRACT_ERROR_REASONS[Number(m[1])] ?? null;
}
