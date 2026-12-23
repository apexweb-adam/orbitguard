import { describe, expect, it } from "vitest";
import { check, DAY_SECONDS, emptyUsage, explain, record, type Policy } from "../src/policy.ts";

const T0 = 1_797_000_000; // a fixed unix time
const API = "CAPI000000000000000000000000000000000000000000000000000";
const GPU = "CGPU000000000000000000000000000000000000000000000000000";
const policy = (over: Partial<Policy> = {}): Policy => ({
  agent: "GAGENT",
  dailyBudget: 100n,
  expiresAt: T0 + 7 * DAY_SECONDS,
  merchants: [
    { merchant: API, perPayment: 10n, perDay: 40n },
    { merchant: GPU, perPayment: 60n, perDay: 80n },
  ],
  revoked: false,
  ...over,
});

describe("orbitguard policy", () => {
  it("allows a payment inside every limit", () => {
    const d = check(policy(), emptyUsage(T0), { merchant: API, amount: 5n, at: T0 });
    expect(d).toEqual({ allowed: true, reason: "ok", remainingToday: 95n });
  });

  it("refuses unknown merchants, caps, expiry, revocation and bad amounts", () => {
    const u = emptyUsage(T0);
    expect(check(policy(), u, { merchant: "CEVIL", amount: 1n, at: T0 }).reason).toBe("merchant_not_allowed");
    expect(check(policy(), u, { merchant: API, amount: 11n, at: T0 }).reason).toBe("over_per_payment_cap");
    expect(check(policy(), u, { merchant: API, amount: 1n, at: T0 + 8 * DAY_SECONDS }).reason).toBe("expired");
    expect(check(policy({ revoked: true }), u, { merchant: API, amount: 1n, at: T0 }).reason).toBe("revoked");
    expect(check(policy(), u, { merchant: API, amount: 0n, at: T0 }).reason).toBe("non_positive_amount");
  });

  it("enforces the per-merchant daily cap across payments", () => {
    let u = emptyUsage(T0);
    for (let i = 0; i < 4; i++) u = record(policy(), u, { merchant: API, amount: 10n, at: T0 + i });
    const d = check(policy(), u, { merchant: API, amount: 1n, at: T0 + 10 });
    expect(d.reason).toBe("over_merchant_daily_cap");
    expect(explain(d)).toMatch(/daily cap/);
  });

  it("enforces the overall daily budget across merchants", () => {
    let u = emptyUsage(T0);
    u = record(policy(), u, { merchant: GPU, amount: 60n, at: T0 });
    u = record(policy(), u, { merchant: API, amount: 10n, at: T0 });
    u = record(policy(), u, { merchant: API, amount: 10n, at: T0 });
    u = record(policy(), u, { merchant: API, amount: 10n, at: T0 });
    expect(u.spentToday).toBe(90n);
    expect(check(policy(), u, { merchant: GPU, amount: 20n, at: T0 }).reason).toBe("over_daily_budget");
  });

  it("resets usage at the next UTC day", () => {
    let u = emptyUsage(T0);
    u = record(policy(), u, { merchant: GPU, amount: 60n, at: T0 });
    u = record(policy(), u, { merchant: GPU, amount: 20n, at: T0 });
    expect(check(policy(), u, { merchant: GPU, amount: 1n, at: T0 }).allowed).toBe(false);
    const tomorrow = T0 + DAY_SECONDS;
    expect(check(policy(), u, { merchant: GPU, amount: 60n, at: tomorrow }).allowed).toBe(true);
  });

  it("record() throws on a refused spend and never mutates its input", () => {
    const u = emptyUsage(T0);
    expect(() => record(policy(), u, { merchant: API, amount: 99n, at: T0 })).toThrow(/over_per_payment_cap/);
    record(policy(), u, { merchant: API, amount: 5n, at: T0 });
    expect(u.spentToday).toBe(0n);
    expect(u.perMerchantToday.size).toBe(0);
  });
});
